const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const { upsertUser, getUser, createLog } = require('../services/firebaseService');

const DEFAULT_PERMISSIONS = {
  view_applications: false,
  manage_applications: false,
  view_reports: false,
  manage_reports: false,
  view_logs: false,
  view_blacklist: false,
  manage_blacklist: false,
  manage_users: false,
  manage_roles: false,
  manage_settings: false,
  use_moderation: false,
  manage_events: false,
  manage_music: false,
};

/**
 * POST /api/auth/register
 * Called after first login to create/update the user record in Firestore.
 */
router.post('/register', authenticate, async (req, res) => {
  try {
    const { uid, email, name, picture } = req.user;
    const existing = await getUser(uid);

    if (!existing) {
      // New user — create record with default (no) permissions
      const userData = {
        uid,
        email,
        displayName: name || email,
        photoURL:    picture || null,
        role:        null,             // Assigned manually by Founder/Co-Founder
        permissions: DEFAULT_PERMISSIONS,
        discordId:   null,
        discordUsername: null,
        linkedAccounts: { google: true, discord: false },
        active:      true,
        createdAt:   new Date().toISOString(),
      };
      await upsertUser(uid, userData);
      await createLog({ type: 'auth', description: `New user registered: ${email}`, actorId: uid, actorName: name });
      return res.status(201).json({ message: 'User created', user: userData });
    }

    // Existing — update display info
    await upsertUser(uid, { displayName: name, photoURL: picture, email });
    return res.json({ message: 'User updated', user: existing });
  } catch (err) {
    console.error('[AUTH/REGISTER]', err);
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/auth/me
 * Returns current user's Firestore profile.
 */
router.get('/me', authenticate, async (req, res) => {
  try {
    const user = await getUser(req.user.uid);
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/auth/link-discord
 * Links a Discord account to the logged-in user.
 * Body: { discordId, discordUsername, discordAvatar }
 */
router.post('/link-discord', authenticate, async (req, res) => {
  try {
    const { discordId, discordUsername, discordAvatar } = req.body;
    if (!discordId || !discordUsername) return res.status(400).json({ error: 'Missing Discord data' });

    await upsertUser(req.user.uid, {
      discordId,
      discordUsername,
      discordAvatar: discordAvatar || null,
      'linkedAccounts.discord': true,
    });

    await createLog({
      type: 'auth',
      description: `Discord account linked: ${discordUsername}`,
      actorId: req.user.uid,
      actorName: req.userData.displayName,
    });

    res.json({ message: 'Discord account linked' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
