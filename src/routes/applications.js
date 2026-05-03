const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const { requireRoleOrPermission, requireRole } = require('../middleware/permissions');
const { getApplications, updateApplication, createLog } = require('../services/firebaseService');
const { sendWebhook, applicationEmbed, addRole, sendDM } = require('../services/discordService');

/**
 * GET /api/applications
 * Query: ?status=pending|accepted|denied
 */
router.get('/', authenticate, requireRoleOrPermission('Executive', 'view_applications'), async (req, res) => {
  try {
    const apps = await getApplications(req.query.status || null);
    res.json(apps);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/applications/:id
 */
router.get('/:id', authenticate, requireRoleOrPermission('Executive', 'view_applications'), async (req, res) => {
  try {
    const { db } = require('../config/firebase');
    const doc = await db.collection('applications').doc(req.params.id).get();
    if (!doc.exists) return res.status(404).json({ error: 'Application not found' });
    res.json({ id: doc.id, ...doc.data() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * PATCH /api/applications/:id/review
 * Body: { status: 'accepted'|'denied', notes, discordRoleId? }
 */
router.patch('/:id/review', authenticate, requireRoleOrPermission('Executive', 'manage_applications'), async (req, res) => {
  try {
    const { status, notes, discordRoleId } = req.body;
    if (!['accepted', 'denied'].includes(status)) return res.status(400).json({ error: 'Invalid status' });

    const { db } = require('../config/firebase');
    const doc = await db.collection('applications').doc(req.params.id).get();
    if (!doc.exists) return res.status(404).json({ error: 'Application not found' });

    const app = { id: doc.id, ...doc.data() };

    await updateApplication(req.params.id, {
      status,
      notes:      notes || '',
      reviewedAt: new Date().toISOString(),
      reviewedBy: req.userData.displayName,
      reviewerId: req.user.uid,
    });

    // If accepted and applicant has Discord linked, assign role
    if (status === 'accepted' && app.discordId && discordRoleId) {
      try {
        await addRole(app.discordId, discordRoleId);
      } catch (e) {
        console.warn('[DISCORD ROLE]', e.message);
      }
    }

    // DM applicant if Discord ID known
    if (app.discordId) {
      const msg = status === 'accepted'
        ? `✅ Your staff application has been **accepted**! Welcome to the team.`
        : `❌ Your staff application has been **denied**. ${notes ? `Reason: ${notes}` : ''}`;
      try { await sendDM(app.discordId, msg); } catch (_) {}
    }

    // Webhook notification
    await sendWebhook(process.env.DISCORD_WEBHOOK_APPLICATIONS, applicationEmbed(app, status));

    // Log
    await createLog({
      type: 'application',
      description: `Application ${status} for ${app.name}`,
      actorId:    req.user.uid,
      actorName:  req.userData.displayName,
      targetName: app.name,
      fields: { status, notes },
    });

    res.json({ message: `Application ${status}` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * DELETE /api/applications/:id
 */
router.delete('/:id', authenticate, requireRole('Co-Founder'), async (req, res) => {
  try {
    const { db } = require('../config/firebase');
    await db.collection('applications').doc(req.params.id).delete();
    await createLog({ type: 'application', description: `Application deleted`, actorId: req.user.uid, actorName: req.userData.displayName });
    res.json({ message: 'Deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
