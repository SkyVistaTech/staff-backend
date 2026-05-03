// Role hierarchy — higher index = higher authority
const ROLE_HIERARCHY = [
  'Unpaid Interns',
  'Interns',
  'Overpaid Interns',
  'Moderation Manager',
  'Event Manager',
  'Community Manager',
  'Staff Coordinator',
  'Executive',
  'Co-Founder',
  'Founder',
];

function getRoleLevel(role) {
  const idx = ROLE_HIERARCHY.indexOf(role);
  return idx === -1 ? -1 : idx;
}

/**
 * Require a minimum role level.
 * Usage: requireRole('Executive')
 */
function requireRole(minimumRole) {
  return (req, res, next) => {
    const userRole = req.userData?.role;
    if (!userRole) return res.status(403).json({ error: 'No role assigned' });

    if (getRoleLevel(userRole) >= getRoleLevel(minimumRole)) {
      return next();
    }
    return res.status(403).json({ error: `Requires ${minimumRole} or higher` });
  };
}

/**
 * Require a specific permission flag.
 * Usage: requirePermission('manage_applications')
 */
function requirePermission(permission) {
  return (req, res, next) => {
    const userData = req.userData;
    if (!userData) return res.status(403).json({ error: 'Unauthorized' });

    // Founder always passes
    if (userData.role === 'Founder') return next();

    if (userData.permissions?.[permission] === true) {
      return next();
    }
    return res.status(403).json({ error: `Missing permission: ${permission}` });
  };
}

/**
 * Require role OR permission (either satisfies).
 */
function requireRoleOrPermission(minimumRole, permission) {
  return (req, res, next) => {
    const userData = req.userData;
    if (!userData) return res.status(403).json({ error: 'Unauthorized' });
    if (userData.role === 'Founder') return next();

    const hasRole = getRoleLevel(userData.role) >= getRoleLevel(minimumRole);
    const hasPerm = userData.permissions?.[permission] === true;

    if (hasRole || hasPerm) return next();
    return res.status(403).json({ error: 'Insufficient permissions' });
  };
}

module.exports = { requireRole, requirePermission, requireRoleOrPermission, getRoleLevel, ROLE_HIERARCHY };
