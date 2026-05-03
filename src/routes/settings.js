const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/permissions');
const { getSetting, setSetting, createLog } = require('../services/firebaseService');

const SETTINGS_KEYS = ['verification', 'autorole', 'bot', 'webhooks', 'system'];

router.get('/:key', authenticate, requireRole('Overpaid Interns'), async (req, res) => {
  try {
    if (!SETTINGS_KEYS.includes(req.params.key)) return res.status(400).json({ error: 'Invalid settings key' });
    const data = await getSetting(req.params.key);
    res.json(data || {});
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:key', authenticate, requireRole('Co-Founder'), async (req, res) => {
  try {
    if (!SETTINGS_KEYS.includes(req.params.key)) return res.status(400).json({ error: 'Invalid settings key' });
    // Only Founder can touch system settings
    if (req.params.key === 'system' && req.userData.role !== 'Founder') {
      return res.status(403).json({ error: 'Only Founder can modify system settings' });
    }
    await setSetting(req.params.key, req.body);
    await createLog({
      type:        'settings',
      description: `Settings updated: ${req.params.key}`,
      actorId:     req.user.uid,
      actorName:   req.userData.displayName,
    });
    res.json({ message: 'Settings saved' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
