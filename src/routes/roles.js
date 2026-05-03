const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/permissions');
const { getRoles, upsertRole, createLog } = require('../services/firebaseService');
const { ROLE_HIERARCHY } = require('../middleware/permissions');

// Seed default roles if not present — call this once on first boot
async function seedDefaultRoles() {
  const { db } = require('../config/firebase');
  const snap = await db.collection('roles').limit(1).get();
  if (!snap.empty) return;

  const defaults = ROLE_HIERARCHY.map((name, idx) => ({
    name,
    level: idx,
    discordRoleId: null,
    color: '#6366f1',
    permissions: {
      view_applications:    idx >= 7,  // Executive+
      manage_applications:  idx >= 7,
      view_reports:         idx >= 1,  // Unpaid Interns+
      manage_reports:       idx >= 2,
      view_logs:            idx >= 2,
      view_blacklist:       idx >= 7,
      manage_blacklist:     idx >= 8,  // Co-Founder+
      manage_users:         idx >= 8,
      manage_roles:         idx >= 8,
      manage_settings:      idx >= 9,  // Founder only
      use_moderation:       idx >= 1,
      manage_events:        idx >= 4,  // Event Manager+
      manage_music:         idx >= 2,
    },
    createdAt: new Date().toISOString(),
  }));

  const batch = db.batch();
  defaults.forEach(r => batch.set(db.collection('roles').doc(r.name), r));
  await batch.commit();
  console.log('[ROLES] Default roles seeded');
}

seedDefaultRoles().catch(console.error);

router.get('/', authenticate, async (req, res) => {
  try {
    const roles = await getRoles();
    res.json(roles);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * PUT /api/roles/:name
 * Create or update a role definition.
 * Body: { discordRoleId, color, permissions }
 */
router.put('/:name', authenticate, requireRole('Co-Founder'), async (req, res) => {
  try {
    const { discordRoleId, color, permissions } = req.body;
    await upsertRole(req.params.name, { discordRoleId, color, permissions });
    await createLog({
      type: 'role_management',
      description: `Role updated: ${req.params.name}`,
      actorId:   req.user.uid,
      actorName: req.userData.displayName,
    });
    res.json({ message: 'Role updated' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
