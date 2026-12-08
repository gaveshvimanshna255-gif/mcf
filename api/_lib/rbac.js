// ============================================================================
// Movie Mania LK — Role Based Access Control
//
// Single source of truth for what Owner / Admin / Subber may do.
// UI code may use this to hide navigation, but the server is authoritative:
// every admin endpoint must call guard()/hasPermission() before doing any work.
//
// Owner  : every permission, always. Cannot be restricted.
// Admin  : the ADMIN defaults below, plus/minus per-user overrides that an
//          Owner saved from the Team screen. Overrides are stored on the user
//          record as an array of { k: "permission.key", v: boolean } pairs
//          (RTDB keys cannot contain '.') and applied live.
// Subber : fixed role, no overrides.
//
// Only permissions that a real endpoint checks are listed in the UI catalog.
// PENDING_PERMISSIONS are kept for compatibility but are hidden because no
// endpoint enforces them yet.
// ============================================================================

export const ROLES = ['owner', 'admin', 'subber'];

// Permissions that at least one endpoint enforces today.
export const ENFORCED_PERMISSIONS = [
  'overview.view',
  'analytics.view',
  'catalog.read',
  'catalog.write',
  'catalog.delete',
  'catalog.approve',
  'catalog.publish',
  'subtitle.read',
  'subtitle.write',
  'subtitle.approve',
  'moderation.read',
  'moderation.write',
  'users.read',
  'users.write',
  'team.read',
  'team.create',
  'team.update',
  'team.delete',
  'audit.read',
  'settings.read',
  'settings.write',
  'media.write',
  'botfiles.write',
];

// Declared in an earlier phase but not checked by any endpoint yet.
// Hidden from the permission editor so Owners are not given false toggles.
export const PENDING_PERMISSIONS = [
  'subtitle.delete',
  'session.view',
  'session.revoke',
  'audit.export',
  'settings.security',
  'botfiles.read',
  'ads.read',
  'ads.write',
];

// Full historical list (Owner gets all of these).
export const PERMISSIONS = [...ENFORCED_PERMISSIONS, ...PENDING_PERMISSIONS];

// Core permissions every active account always has. Not editable, because the
// dashboard needs somewhere to land.
export const CORE_PERMISSIONS = ['overview.view'];

// Never grantable to an Admin, no matter what an Owner toggles.
export const OWNER_ONLY_PERMISSIONS = [
  'settings.read',
  'settings.write',
  'settings.security',
  'team.create',
  'team.update',
  'team.delete',
  'session.revoke',
  'audit.read',
  'audit.export',
  // Direct publishing bypasses the approval queue, so it stays Owner-only.
  'catalog.publish',
];

// Groups shown in the Team → Permissions editor. This is the single source of
// labels, so the UI cannot drift from the server.
export const PERMISSION_CATALOG = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    description: 'Landing page and reporting.',
    permissions: [
      {
        key: 'analytics.view',
        label: 'View analytics',
        description: 'Read visitor and content analytics.',
      },
    ],
  },
  {
    id: 'movies',
    label: 'Movies',
    description: 'Catalog records and metadata.',
    permissions: [
      {
        key: 'catalog.read',
        label: 'View movies',
        description: 'Open the Manage list, TMDB search and codec probe.',
      },
      {
        key: 'catalog.write',
        label: 'Add & edit movies',
        description: 'Create and update movie records.',
        dependsOn: ['catalog.read'],
      },
      {
        key: 'catalog.delete',
        label: 'Delete movies',
        description: 'Permanently remove movie records.',
        dependsOn: ['catalog.read'],
        destructive: true,
      },
      {
        key: 'catalog.approve',
        label: 'Approve submitted movies',
        description:
          'Review titles submitted by other Admins and publish or reject them. You can never approve your own submission.',
        dependsOn: ['catalog.read'],
      },
    ],
  },
  {
    id: 'subtitles',
    label: 'Subtitles',
    description: 'Subtitle queue and publishing.',
    permissions: [
      {
        key: 'subtitle.read',
        label: 'View submissions',
        description: 'See the subtitle review queue.',
      },
      {
        key: 'subtitle.write',
        label: 'Submit subtitles',
        description: 'Upload and submit subtitle files.',
        dependsOn: ['subtitle.read'],
      },
      {
        key: 'subtitle.approve',
        label: 'Approve / reject',
        description: 'Review submissions and publish them to a movie.',
        dependsOn: ['subtitle.read'],
      },
    ],
  },
  {
    id: 'moderation',
    label: 'Moderation',
    description: 'Comments, requests and reports.',
    permissions: [
      {
        key: 'moderation.read',
        label: 'View queues',
        description: 'Read comments, requests and reports.',
      },
      {
        key: 'moderation.write',
        label: 'Moderate content',
        description: 'Hide comments, resolve reports and update requests.',
        dependsOn: ['moderation.read'],
      },
    ],
  },
  {
    id: 'users',
    label: 'Site users',
    description: 'Visitor accounts (not staff).',
    permissions: [
      {
        key: 'users.read',
        label: 'View users',
        description: 'Search and inspect visitor accounts.',
      },
      {
        key: 'users.write',
        label: 'Edit / ban users',
        description: 'Change or remove visitor accounts.',
        dependsOn: ['users.read'],
        destructive: true,
      },
    ],
  },
  {
    id: 'team',
    label: 'Team',
    description: 'Staff visibility. Managing staff stays Owner-only.',
    permissions: [
      {
        key: 'team.read',
        label: 'View staff list',
        description: 'See staff accounts and their roles.',
      },
    ],
  },
  {
    id: 'operations',
    label: 'Media & files',
    description: 'Uploads used by the site and bots.',
    permissions: [
      {
        key: 'media.write',
        label: 'Upload media',
        description: 'Upload posters and other non-subtitle files.',
      },
      {
        key: 'botfiles.write',
        label: 'Upload bot files',
        description: 'Manage files used by the WhatsApp / Telegram bot.',
      },
    ],
  },
];

const DELEGATABLE = new Set(
  PERMISSION_CATALOG.flatMap((group) => group.permissions.map((p) => p.key))
);

// Stable order for diffs and tests.
export const DELEGATABLE_PERMISSIONS = [...DELEGATABLE];

const DEPENDENCIES = new Map();
for (const group of PERMISSION_CATALOG) {
  for (const permission of group.permissions) {
    if (permission.dependsOn?.length) {
      DEPENDENCIES.set(permission.key, permission.dependsOn);
    }
  }
}

const OWNER_PERMISSIONS = [...PERMISSIONS];

// Owner-only powers (settings, team management, audit) are intentionally NOT
// in the Admin default. Admins cannot create staff or change roles.
const ADMIN_PERMISSIONS = [
  'overview.view',
  'analytics.view',
  'catalog.read',
  'catalog.write',
  'catalog.delete',
  'catalog.approve',
  'subtitle.read',
  'subtitle.write',
  'subtitle.approve',
  'moderation.read',
  'moderation.write',
  'users.read',
  'users.write',
  'team.read',
  'media.write',
  'botfiles.write',
];

const SUBBER_PERMISSIONS = [
  'overview.view', // Own upload stats only — the API scopes the data.
  'catalog.read',
  'subtitle.read',
  'subtitle.write',
];

export const ROLE_PERMISSIONS = {
  owner: OWNER_PERMISSIONS,
  admin: ADMIN_PERMISSIONS,
  subber: SUBBER_PERMISSIONS,
};

export function isValidRole(role) {
  return ROLES.includes(role);
}

/** Role defaults only (no per-user overrides). */
export function hasPermission(role, permission) {
  if (!isValidRole(role)) return false;
  const allowed = ROLE_PERMISSIONS[role] || [];
  return allowed.includes(permission);
}

/**
 * Effective permissions for a user.
 * Owners always get everything. Only Admins can have overrides; Subbers are
 * fixed. Dependency violations fail closed (the child is dropped).
 */
export function resolvePermissions(role, overrides) {
  if (!isValidRole(role)) return [];
  const base = ROLE_PERMISSIONS[role] || [];
  if (role !== 'admin' || !overrides || typeof overrides !== 'object') {
    return [...base];
  }

  const effective = new Set(base);
  const applyOverride = (key, value) => {
    if (typeof value !== 'boolean') return;
    if (!DELEGATABLE.has(key)) return;
    if (value) effective.add(key);
    else effective.delete(key);
  };

  if (Array.isArray(overrides)) {
    // RTDB keys cannot contain '.', so overrides are stored as an array of
    // { k: permission key, v: boolean } pairs.
    for (const entry of overrides) {
      if (!entry || typeof entry !== 'object') continue;
      applyOverride(String(entry.k || ''), entry.v);
    }
  } else if (overrides && typeof overrides !== 'object') {
    return [...base];
  } else if (overrides) {
    for (const [key, value] of Object.entries(overrides)) {
      applyOverride(key, value);
    }
  }

  for (const key of [...effective]) {
    const deps = DEPENDENCIES.get(key) || [];
    if (deps.some((dep) => !effective.has(dep))) {
      effective.delete(key);
    }
  }

  return DELEGATABLE_PERMISSIONS.filter((key) => effective.has(key))
    .concat([...effective].filter((key) => !DELEGATABLE.has(key)));
}

export function hasUserPermission(role, overrides, permission) {
  if (role === 'owner') return true;
  return resolvePermissions(role, overrides).includes(permission);
}

/**
 * Validates a list of permission keys sent by the editor, adds missing parent
 * permissions, and returns a stable ordered list.
 * @returns {{ok:true, permissions:string[]}|{ok:false, error:string}}
 */
export function normalizePermissionSelection(selection) {
  if (!Array.isArray(selection)) {
    return { ok: false, error: 'Permissions must be a list.' };
  }

  const chosen = new Set();
  for (const raw of selection) {
    const key = String(raw || '').trim();
    if (!key) continue;
    if (!DELEGATABLE.has(key)) {
      return { ok: false, error: `Permission "${key}" cannot be granted.` };
    }
    chosen.add(key);
  }

  // Enabling a child without its parent would produce a dead toggle.
  for (const key of [...chosen]) {
    for (const dep of DEPENDENCIES.get(key) || []) {
      chosen.add(dep);
    }
  }

  return {
    ok: true,
    permissions: DELEGATABLE_PERMISSIONS.filter((key) => chosen.has(key)),
  };
}

/**
 * Converts an effective permission list into the minimal override object that
 * is stored on the user. Permissions left at the role default are not stored,
 * so new permissions added in future follow the role automatically.
 */
export function overridesFromSelection(role, permissions) {
  if (role !== 'admin') return [];
  const base = new Set(ROLE_PERMISSIONS.admin);
  const chosen = new Set(permissions);
  return DELEGATABLE_PERMISSIONS
    .filter((key) => base.has(key) !== chosen.has(key))
    .map((key) => ({ k: key, v: chosen.has(key) }));
}

/**
 * Returns a 403 Response when the role lacks the permission, otherwise null.
 * Keeping this here avoids repeating the same error shape in every endpoint.
 */
export function forbidden(respondError, permission) {
  return respondError(
    `Forbidden: missing permission '${permission}'`,
    403
  );
}

export function canManageRole(actorRole, targetRole) {
  if (actorRole === 'owner') return true;
  if (actorRole === 'admin') return targetRole === 'subber';
  return false;
}
