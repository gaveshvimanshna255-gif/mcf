// Client-side copy of the permission matrix (UI visibility only).
// The server (api/_lib/rbac.js) is the authoritative enforcement point.
//
// Prefer passing the live user object from /api/admin/auth, which carries the
// effective per-user permission list. The role matrix below is only a fallback
// for older sessions that predate per-user overrides.

const OWNER = ['*'];
const ADMIN = [
  'overview.view', 'analytics.view', 'catalog.read', 'catalog.write',
  'catalog.delete', 'catalog.approve', 'subtitle.read', 'subtitle.write',
  'subtitle.approve', 'moderation.read', 'moderation.write', 'users.read',
  'users.write', 'team.read', 'media.write', 'botfiles.write',
];
const SUBBER = ['overview.view', 'catalog.read', 'subtitle.read', 'subtitle.write'];

const MATRIX = { owner: OWNER, admin: ADMIN, subber: SUBBER };

window.AdminPermissions = {
  has(roleOrUser, permission) {
    if (roleOrUser && typeof roleOrUser === 'object') {
      const list = roleOrUser.permissions;
      if (Array.isArray(list)) return list.includes('*') || list.includes(permission);
      roleOrUser = roleOrUser.role;
    }
    const list = MATRIX[roleOrUser] || [];
    return list.includes('*') || list.includes(permission);
  },
};
