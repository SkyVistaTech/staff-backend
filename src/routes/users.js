const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const { requireRole, requirePermission } = require('../middleware/permissions');
const { getAllUsers, upsertUser, createLog } = require('../services/firebaseService');
const { addRole, removeRole } = require('../services/discordService');
const { ROLE_HIERARCHY } = require('../middleware/permissions');

router.get('/', authenticate, requireRole('Executive'), async (req, res) => {
  try {
    const users = await getAllUsers();
    // Never expose sensitive data
    const safe = users.map(u => ({
      id: u.id, displayName: u.displayName, email: u.email,
      role: u.role, permissions: u.permissions, active: u.active,
      discordId: u.discordId, discordUsername: u.discordUsername,
      linkedAccounts: u.linkedAccounts, createdAt: u.createdAt,
    }));
    res.json(safe);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', authenticate, requireRole('Executive'), async (req, res) => {
  try {
    const { db } = require('../config/firebase');
    const doc = await db.collection('users').doc(req.params.id).get();
    if (!doc.exists) return res.status(404).json({ error: 'User not found' });
    res.json({ id: doc.id, ...doc.data() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * PATCH /api/users/:id/role
 * Assigns a role and syncs Discord.
 * Body: { role, discordRoleId?, previousDiscordRoleId? }
 */
router.patch('/:id/role', authenticate, requireRole('Co-Founder'), async (req, res) => {
  try {
    const { role, discordRoleId, previousDiscordRoleId } = req.body;
    if (!ROLE_HIERARCHY.includes(role)) return res.status(400).json({ error: 'Invalid role' });

    // Don't allow setting Founder unless you ARE Founder
    if (role === 'Founder' && req.userData.role !== 'Founder') {
      return res.status(403).json({ error: 'Only Founder can assign Founder role' });
    }

    const { db } = require('../config/firebase');
    const doc = await db.collection('users').doc(req.params.id).get();
    if (!doc.exists) return res.status(404).json({ error: 'User not found' });
    const target = doc.data();

    await upsertUser(req.params.id, { role });

    // Sync Discord roles
    if (target.discordId) {
      if (previousDiscordRoleId) {
        try { await removeRole(target.discordId, previousDiscordRoleId); } catch (_) {}
      }
      if (discordRoleId) {
        try { await addRole(target.discordId, discordRoleId); } catch (_) {}
      }
    }

    await createLog({
      type:       'user_management',
      description: `Role changed to ${role} for ${target.displayName}`,
      actorId:    req.user.uid,
      actorName:  req.userData.displayName,
      targetId:   req.params.id,
      targetName: target.displayName,
    });

    res.json({ message: 'Role updated' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * PATCH /api/users/:id/permissions
 * Body: { permissions: { key: bool, ... } }
 */
router.patch('/:id/permissions', authenticate, requireRole('Co-Founder'), async (req, res) => {
  try {
    const { permissions } = req.body;
    if (!permissions || typeof permissions !== 'object') return res.status(400).json({ error: 'Invalid permissions object' });

    await upsertUser(req.params.id, { permissions });
    await createLog({
      type: 'user_management',
      description: `Permissions updated for user ${req.params.id}`,
      actorId:   req.user.uid,
      actorName: req.userData.displayName,
      targetId:  req.params.id,
    });
    res.json({ message: 'Permissions updated' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * PATCH /api/users/:id/deactivate
 */
router.patch('/:id/deactivate', authenticate, requireRole('Co-Founder'), async (req, res) => {
  try {
    await upsertUser(req.params.id, { active: false });
    await createLog({
      type: 'user_management',
      description: `User deactivated: ${req.params.id}`,
      actorId:   req.user.uid,
      actorName: req.userData.displayName,
      targetId:  req.params.id,
    });
    res.json({ message: 'User deactivated' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
