const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const { requireRoleOrPermission, requireRole } = require('../middleware/permissions');
const { getLogs } = require('../services/firebaseService');

router.get('/', authenticate, requireRoleOrPermission('Interns', 'view_logs'), async (req, res) => {
  try {
    const { type, userId, limit } = req.query;
    const logs = await getLogs({ type, userId, limit: parseInt(limit) || 100 });
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Hard delete log (Founder only — logs should be immutable normally)
router.delete('/:id', authenticate, requireRole('Founder'), async (req, res) => {
  try {
    const { db } = require('../config/firebase');
    await db.collection('logs').doc(req.params.id).delete();
    res.json({ message: 'Log deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
