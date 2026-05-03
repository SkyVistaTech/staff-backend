const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const { requireRoleOrPermission, requireRole } = require('../middleware/permissions');
const { getReports, updateReport, createLog } = require('../services/firebaseService');
const { sendWebhook, reportEmbed, moderationEmbed } = require('../services/discordService');

router.get('/', authenticate, requireRoleOrPermission('Interns', 'view_reports'), async (req, res) => {
  try {
    const reports = await getReports(req.query.status || null);
    res.json(reports);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', authenticate, requireRoleOrPermission('Interns', 'view_reports'), async (req, res) => {
  try {
    const { db } = require('../config/firebase');
    const doc = await db.collection('reports').doc(req.params.id).get();
    if (!doc.exists) return res.status(404).json({ error: 'Report not found' });
    res.json({ id: doc.id, ...doc.data() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * PATCH /api/reports/:id/resolve
 * Body: { outcome, moderationAction?, notes }
 */
router.patch('/:id/resolve', authenticate, requireRoleOrPermission('Interns', 'manage_reports'), async (req, res) => {
  try {
    const { outcome, moderationAction, notes } = req.body;

    await updateReport(req.params.id, {
      status:     'resolved',
      outcome,
      moderationAction: moderationAction || null,
      notes:      notes || '',
      resolvedAt: new Date().toISOString(),
      resolvedBy: req.userData.displayName,
      resolverId: req.user.uid,
    });

    // Webhook
    await sendWebhook(process.env.DISCORD_WEBHOOK_REPORTS, {
      title: '✅ Report Resolved',
      color: 0x22c55e,
      fields: [
        { name: 'Outcome', value: outcome || 'N/A', inline: true },
        { name: 'Action',  value: moderationAction || 'None', inline: true },
        { name: 'By',      value: req.userData.displayName, inline: true },
        { name: 'Notes',   value: notes || '-', inline: false },
      ],
      timestamp: new Date().toISOString(),
    });

    await createLog({
      type: 'report',
      description: `Report resolved: ${outcome}`,
      actorId:   req.user.uid,
      actorName: req.userData.displayName,
      fields:    { outcome, moderationAction, notes },
    });

    res.json({ message: 'Report resolved' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * PATCH /api/reports/:id/assign
 * Body: { assigneeId, assigneeName }
 */
router.patch('/:id/assign', authenticate, requireRoleOrPermission('Moderation Manager', 'manage_reports'), async (req, res) => {
  try {
    const { assigneeId, assigneeName } = req.body;
    await updateReport(req.params.id, { status: 'in-review', assigneeId, assigneeName });
    res.json({ message: 'Report assigned' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', authenticate, requireRole('Co-Founder'), async (req, res) => {
  try {
    const { db } = require('../config/firebase');
    await db.collection('reports').doc(req.params.id).delete();
    res.json({ message: 'Deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
