const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const { requireRole, requireRoleOrPermission } = require('../middleware/permissions');
const { getBlacklist, addToBlacklist, updateBlacklist, createLog } = require('../services/firebaseService');

router.get('/', authenticate, requireRoleOrPermission('Executive', 'view_blacklist'), async (req, res) => {
  try {
    res.json(await getBlacklist());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/blacklist
 * Body: { email, reason, discordId? }
 */
router.post('/', authenticate, requireRole('Co-Founder'), async (req, res) => {
  try {
    const { email, reason, discordId } = req.body;
    if (!email) return res.status(400).json({ error: 'Email is required' });

    const entry = await addToBlacklist({
      email,
      reason:    reason || '',
      discordId: discordId || null,
      addedBy:   req.userData.displayName,
      addedById: req.user.uid,
    });

    await createLog({
      type:        'blacklist',
      description: `Email blacklisted: ${email}`,
      actorId:     req.user.uid,
      actorName:   req.userData.displayName,
      fields:      { email, reason },
    });

    res.status(201).json(entry);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * PATCH /api/blacklist/:id
 * Toggle active status or update reason.
 * Body: { active?, reason? }
 */
router.patch('/:id', authenticate, requireRole('Co-Founder'), async (req, res) => {
  try {
    const updates = {};
    if (req.body.active !== undefined) updates.active = req.body.active;
    if (req.body.reason !== undefined) updates.reason = req.body.reason;

    await updateBlacklist(req.params.id, updates);
    await createLog({
      type:        'blacklist',
      description: `Blacklist entry updated: ${req.params.id}`,
      actorId:     req.user.uid,
      actorName:   req.userData.displayName,
    });
    res.json({ message: 'Updated' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * DELETE /api/blacklist/:id
 */
router.delete('/:id', authenticate, requireRole('Founder'), async (req, res) => {
  try {
    const { db } = require('../config/firebase');
    await db.collection('blacklist').doc(req.params.id).delete();
    res.json({ message: 'Deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
