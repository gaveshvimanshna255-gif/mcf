// ============================================================================
// Movie Mania LK — Team & roles API
// Endpoint: /api/admin/team
//
// Owner: create Owner/Admin/Subber, change roles, suspend/delete any account.
// Admin: create/manage Subbers only.
// Subber: no access.
// ============================================================================

import { json, error, handleOptions } from '../_lib/respond.js';
import { guard } from '../_lib/adminSession.js';
import { canManageRole, isValidRole, PERMISSION_CATALOG, DELEGATABLE_PERMISSIONS, normalizePermissionSelection, overridesFromSelection, resolvePermissions } from '../_lib/rbac.js';
import {
  getAdminUsers,
  getAdminUser,
  putAdminUser,
  patchAdminUser,
  removeAdminUser,
} from '../_lib/rtdb.js';
import { signUp, sendPasswordReset } from '../_lib/fbAuth.js';
import {
  generateTemporaryPassword,
  isValidEmail,
  isStrongPassword,
} from '../_lib/passwords.js';
import { writeAudit } from '../_lib/audit.js';

export const config = {
  runtime: 'edge',
};

const NO_STORE = { 'Cache-Control': 'no-store' };

function ok(data, status = 200) {
  return json(data, status, NO_STORE);
}

function fail(message, status = 400) {
  return error(message, status, NO_STORE);
}

function publicUser(uid, user) {
  return {
    uid,
    email: user.email || '',
    name: user.name || user.displayName || '',
    displayName: user.displayName || user.name || '',
    role: user.role,
    status: user.status || 'active',
    trusted: !!user.trusted,
    permissions: resolvePermissions(user.role, user.permissions),
    permissionOverrides: Array.isArray(user.permissions) ? user.permissions : [],
    mustChangePassword: !!user.mustChangePassword,
    createdAt: user.createdAt || null,
    lastLoginAt: user.lastLoginAt || null,
    createdBy: user.createdBy || null,
  };
}

async function authorize(request, permission) {
  return guard(request, permission, (message, status) => error(message, status, NO_STORE));
}

async function isLastActiveOwner(uid) {
  const users = (await getAdminUsers()) || {};
  const owners = Object.entries(users).filter(
    ([id, u]) => u && u.role === 'owner' && u.status === 'active' && id !== uid
  );
  return owners.length === 0;
}

export default async function handler(request) {
  if (request.method === 'OPTIONS') return handleOptions();

  try {
    const url = new URL(request.url);
    const method = request.method;
    const body = method === 'GET' || method === 'DELETE' ? {} : await request.json().catch(() => ({}));
    const uid = body.uid || url.searchParams.get('uid') || '';
    const action = body.action || url.searchParams.get('action') || '';

    // --------------------------------------------------------------- LIST
    if (method === 'GET' || action === 'list') {
      const auth = await authorize(request, 'team.read');
      if (!auth.allowed) return auth.response;

      const users = (await getAdminUsers()) || {};
      const list = Object.entries(users).map(([id, u]) => publicUser(id, u));
      list.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      return ok({
        members: list,
        canCreateAdmin: auth.ctx.role === 'owner',
        canCreateOwner: auth.ctx.role === 'owner',
        canEditPermissions: auth.ctx.role === 'owner',
        permissionCatalog: PERMISSION_CATALOG,
        delegatablePermissions: DELEGATABLE_PERMISSIONS,
      });
    }

    // ------------------------------------------------------------- CREATE
    if (method === 'POST' && (!action || action === 'add' || action === 'create')) {
      const auth = await authorize(request, 'team.create');
      if (!auth.allowed) return auth.response;

      const email = String(body.email || '').trim().toLowerCase();
      const name = String(body.displayName || body.name || '').trim().slice(0, 80);
      const role = String(body.role || 'subber');

      if (!isValidEmail(email)) return fail('Enter a valid email address.', 400);
      if (!isValidRole(role)) return fail('Invalid role.', 400);
      if (!canManageRole(auth.ctx.role, role)) {
        return fail('You may only create Subber accounts.', 403);
      }
      if (!name) return fail('Display name is required.', 400);

      // Optional per-user permissions for a new Admin. Owners only.
      let permissionOverrides = {};
      if (body.permissions !== undefined) {
        if (auth.ctx.role !== 'owner') {
          return fail('Only Owners can set permissions.', 403);
        }
        if (role !== 'admin') {
          return fail('Permissions can only be set for Admin accounts.', 400);
        }
        const normalized = normalizePermissionSelection(body.permissions);
        if (!normalized.ok) return fail(normalized.error, 400);
        permissionOverrides = overridesFromSelection('admin', normalized.permissions);
      }

      const userPass = String(body.password || '').trim();
      const initialPassword = userPass && userPass.length >= 6 ? userPass : generateTemporaryPassword();

      const created = await signUp(email, initialPassword);
      if (!created.ok) return fail(created.message, created.status);

      const newUid = created.data.localId;
      const now = Date.now();
      const record = {
        email,
        name,
        displayName: name,
        role,
        status: 'active',
        trusted: role === 'subber' ? !!body.trusted : false,
        permissions: permissionOverrides,
        mustChangePassword: !userPass,
        sessionVersion: 1,
        createdBy: auth.ctx.uid,
        createdAt: now,
        lastLoginAt: null,
      };
      await putAdminUser(newUid, record);

      await writeAudit(auth.ctx, 'team.create', {
        resourceType: 'adminUser',
        resourceId: newUid,
        metadata: { email, role, name },
        request,
      });

      return ok({
        success: true,
        member: publicUser(newUid, record),
        credentials: { email, temporaryPassword: initialPassword },
      });
    }

    // ------------------------------------------------------------- ACTION: SUSPEND / ACTIVATE
    if (method === 'POST' && (action === 'suspend' || action === 'activate')) {
      const auth = await authorize(request, 'team.update');
      if (!auth.allowed) return auth.response;
      if (!uid) return fail('Missing uid.', 400);

      const target = await getAdminUser(uid);
      if (!target) return fail('Team member not found.', 404);
      if (!canManageRole(auth.ctx.role, target.role)) {
        return fail('You cannot manage this account.', 403);
      }
      if (uid === auth.ctx.uid) {
        return fail('You cannot change status of your own account.', 409);
      }

      const status = action === 'suspend' ? 'suspended' : 'active';
      const patch = { status, sessionVersion: Number(target.sessionVersion || 1) + 1 };
      await patchAdminUser(uid, patch);

      await writeAudit(auth.ctx, `team.${action}`, {
        resourceType: 'adminUser',
        resourceId: uid,
        metadata: { email: target.email, status },
        request,
      });

      return ok({ success: true, member: publicUser(uid, { ...target, ...patch }) });
    }

    // ------------------------------------------------------------- RESET PASSWORD
    if (method === 'POST' && action === 'reset-password') {
      const auth = await authorize(request, 'team.update');
      if (!auth.allowed) return auth.response;
      if (!uid) return fail('Missing uid.', 400);

      const target = await getAdminUser(uid);
      if (!target) return fail('Team member not found.', 404);
      if (!canManageRole(auth.ctx.role, target.role)) {
        return fail('You cannot manage this account.', 403);
      }

      const sent = await sendPasswordReset(target.email);
      if (!sent.ok) return fail(sent.message, sent.status);

      await writeAudit(auth.ctx, 'team.password.reset', {
        resourceType: 'adminUser',
        resourceId: uid,
        metadata: { email: target.email },
        request,
      });
      return ok({ success: true, message: 'Password reset email sent.' });
    }

    // ------------------------------------------------------------- UPDATE (PATCH)
    if (method === 'PATCH' || (method === 'POST' && action === 'update')) {
      const auth = await authorize(request, 'team.update');
      if (!auth.allowed) return auth.response;
      if (!uid) return fail('Missing uid.', 400);

      const target = await getAdminUser(uid);
      if (!target) return fail('Team member not found.', 404);
      if (!canManageRole(auth.ctx.role, target.role)) {
        return fail('You cannot manage this account.', 403);
      }

      const patch = {};
      const changed = [];

      if (body.role !== undefined) {
        const role = String(body.role);
        if (!isValidRole(role)) return fail('Invalid role.', 400);
        if (auth.ctx.role !== 'owner') {
          return fail('Only Owners can change roles.', 403);
        }
        if (target.role === 'owner' && role !== 'owner' && (await isLastActiveOwner(uid))) {
          return fail('The last Owner cannot be demoted.', 409);
        }
        if (uid === auth.ctx.uid && role !== 'owner' && (await isLastActiveOwner(uid))) {
          return fail('The last Owner cannot be demoted.', 409);
        }
        patch.role = role;
        changed.push(`role:${target.role}->${role}`);
      }

      if (body.status !== undefined) {
        const status = String(body.status);
        if (!['active', 'suspended', 'disabled'].includes(status)) {
          return fail('Invalid status.', 400);
        }
        if (auth.ctx.role !== 'owner' && target.role !== 'subber') {
          return fail('Only Owners can suspend Admins or Owners.', 403);
        }
        if (uid === auth.ctx.uid && status !== 'active') {
          return fail('You cannot suspend your own account.', 409);
        }
        patch.status = status;
        changed.push(`status:${target.status || 'active'}->${status}`);
      }

      if (body.trusted !== undefined) {
        patch.trusted = !!body.trusted;
        changed.push(`trusted:${!!body.trusted}`);
      }

      const nextRole = patch.role || target.role;

      if (body.permissions !== undefined) {
        if (auth.ctx.role !== 'owner') {
          return fail('Only Owners can change permissions.', 403);
        }
        if (nextRole !== 'admin') {
          return fail('Permissions can only be set for Admin accounts.', 400);
        }
        const normalized = normalizePermissionSelection(body.permissions);
        if (!normalized.ok) return fail(normalized.error, 400);
        patch.permissions = overridesFromSelection('admin', normalized.permissions);
        changed.push('permissions');
      } else if (patch.role !== undefined && patch.role !== 'admin') {
        // Demoting an Admin must not leave stale grants behind.
        patch.permissions = null;
        changed.push('permissions:cleared');
      }

      if (!changed.length) return fail('No changes supplied.', 400);

      patch.sessionVersion = Number(target.sessionVersion || 1) + 1;
      await patchAdminUser(uid, patch);

      await writeAudit(auth.ctx, 'team.update', {
        resourceType: 'adminUser',
        resourceId: uid,
        metadata: { changes: changed },
        request,
      });

      return ok({ success: true, member: publicUser(uid, { ...target, ...patch }) });
    }

    // ------------------------------------------------------------- DELETE / REMOVE
    if (method === 'DELETE' || (method === 'POST' && (action === 'remove' || action === 'delete'))) {
      const auth = await authorize(request, 'team.delete');
      if (!auth.allowed) return auth.response;
      if (!uid) return fail('Missing uid.', 400);

      const target = await getAdminUser(uid);
      if (!target) return fail('Team member not found.', 404);
      if (uid === auth.ctx.uid) return fail('You cannot delete your own account.', 409);
      if (target.role === 'owner' && (await isLastActiveOwner(uid))) {
        return fail('The last Owner cannot be deleted.', 409);
      }

      await removeAdminUser(uid);
      await writeAudit(auth.ctx, 'team.delete', {
        resourceType: 'adminUser',
        resourceId: uid,
        metadata: { email: target.email, role: target.role },
        request,
      });
      return ok({
        success: true,
        note: 'Admin access revoked.',
      });
    }

    return fail('Method not allowed', 405);
  } catch (err) {
    return fail(err.message || 'Team operation failed', 500);
  }
}
