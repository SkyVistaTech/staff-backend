const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const { requireRoleOrPermission, requireRole } = require('../middleware/permissions');
const { kickMember, banMember, unbanMember, timeoutMember } = require('../services/discordService');
const { sendWebhook, moderationEmbed } = require('../services/discordService');
const { createLog } = require('../services/firebaseService');

function parseDuration(str) {
  // Parse strings like "10m", "1h", "7d" into milliseconds
  const units = { s: 1000, m: 60000, h: 3600000, d: 86400000 };
  const match = str?.match(/^(\d+)([smhd])$/i);
  if (!match) return null;
  return parseInt(match[1]) * (units[match[2].toLowerCase()] || 0);
}

/**
 * POST /api/bot/kick
 * Body: { discordId, targetTag, reason }
 */
router.post('/kick', authenticate, requireRoleOrPermission('Interns', 'use_moderation'), async (req, res) => {
  try {
    const { discordId, targetTag, reason } = req.body;
    await kickMember(discordId, reason);
    const action = { type: 'kick', targetTag, moderator: req.userData.displayName, reason };
    await sendWebhook(process.env.DISCORD_WEBHOOK_MODERATION, moderationEmbed(action));
    await createLog({ type: 'moderation', description: `Kicked ${targetTag}: ${reason}`, actorId: req.user.uid, actorName: req.userData.displayName, fields: action });
    res.json({ message: `${targetTag} kicked` });
  } catch (err) {
    res.status(500).json({ error: err.response?.data?.message || err.message });
  }
});

/**
 * POST /api/bot/ban
 * Body: { discordId, targetTag, reason, deleteMessageDays? }
 */
router.post('/ban', authenticate, requireRoleOrPermission('Overpaid Interns', 'use_moderation'), async (req, res) => {
  try {
    const { discordId, targetTag, reason, deleteMessageDays = 0 } = req.body;
    await banMember(discordId, reason, deleteMessageDays);
    const action = { type: 'ban', targetTag, moderator: req.userData.displayName, reason };
    await sendWebhook(process.env.DISCORD_WEBHOOK_MODERATION, moderationEmbed(action));
    await createLog({ type: 'moderation', description: `Banned ${targetTag}: ${reason}`, actorId: req.user.uid, actorName: req.userData.displayName, fields: action });
    res.json({ message: `${targetTag} banned` });
  } catch (err) {
    res.status(500).json({ error: err.response?.data?.message || err.message });
  }
});

/**
 * POST /api/bot/unban
 * Body: { discordId, targetTag, reason? }
 */
router.post('/unban', authenticate, requireRoleOrPermission('Overpaid Interns', 'use_moderation'), async (req, res) => {
  try {
    const { discordId, targetTag, reason } = req.body;
    await unbanMember(discordId);
    const action = { type: 'unban', targetTag, moderator: req.userData.displayName, reason };
    await sendWebhook(process.env.DISCORD_WEBHOOK_MODERATION, moderationEmbed(action));
    await createLog({ type: 'moderation', description: `Unbanned ${targetTag}`, actorId: req.user.uid, actorName: req.userData.displayName });
    res.json({ message: `${targetTag} unbanned` });
  } catch (err) {
    res.status(500).json({ error: err.response?.data?.message || err.message });
  }
});

/**
 * POST /api/bot/timeout
 * Body: { discordId, targetTag, duration: "10m"|"1h"|"1d", reason }
 */
router.post('/timeout', authenticate, requireRoleOrPermission('Unpaid Interns', 'use_moderation'), async (req, res) => {
  try {
    const { discordId, targetTag, duration, reason } = req.body;
    const ms = parseDuration(duration);
    if (!ms) return res.status(400).json({ error: 'Invalid duration. Use format: 10m, 1h, 7d' });

    await timeoutMember(discordId, ms, reason);
    const action = { type: 'timeout', targetTag, moderator: req.userData.displayName, reason, duration };
    await sendWebhook(process.env.DISCORD_WEBHOOK_MODERATION, moderationEmbed(action));
    await createLog({ type: 'moderation', description: `Timed out ${targetTag} for ${duration}: ${reason}`, actorId: req.user.uid, actorName: req.userData.displayName, fields: action });
    res.json({ message: `${targetTag} timed out for ${duration}` });
  } catch (err) {
    res.status(500).json({ error: err.response?.data?.message || err.message });
  }
});

/**
 * POST /api/bot/warn
 * Body: { discordId, targetTag, reason }
 * Warns are stored only — no Discord API call needed.
 */
router.post('/warn', authenticate, requireRoleOrPermission('Unpaid Interns', 'use_moderation'), async (req, res) => {
  try {
    const { discordId, targetTag, reason } = req.body;
    const { db } = require('../config/firebase');
    const { admin } = require('../config/firebase');

    // Store warn in Firestore
    await db.collection('logs').add({
      type:       'warn',
      targetId:   discordId,
      targetTag,
      reason,
      actorId:    req.user.uid,
      actorName:  req.userData.displayName,
      timestamp:  admin.firestore.FieldValue.serverTimestamp(),
    });

    const action = { type: 'warn', targetTag, moderator: req.userData.displayName, reason };
    await sendWebhook(process.env.DISCORD_WEBHOOK_MODERATION, moderationEmbed(action));
    res.json({ message: `${targetTag} warned` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
