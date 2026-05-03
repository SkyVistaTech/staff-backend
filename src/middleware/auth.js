const { auth, db } = require('../config/firebase');

/**
 * Verifies Firebase ID token from Authorization header.
 * Attaches `req.user` (Firebase auth user) and `req.userData` (Firestore user doc).
 */
async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Missing or invalid Authorization header' });
    }

    const token = header.split('Bearer ')[1];
    const decoded = await auth.verifyIdToken(token);

    req.user = decoded;

    // Fetch Firestore user for role/permission data
    const userDoc = await db.collection('users').doc(decoded.uid).get();
    if (!userDoc.exists) {
      return res.status(403).json({ error: 'User not registered in system' });
    }

    req.userData = { id: decoded.uid, ...userDoc.data() };
    next();
  } catch (err) {
    console.error('[AUTH]', err.message);
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

/**
 * Verifies a static API key for internal service calls (e.g., Google Forms, bot).
 */
function requireApiKey(req, res, next) {
  const key = req.headers['x-api-key'] || req.query.apiKey;
  if (!key || key !== process.env.API_KEY) {
    return res.status(401).json({ error: 'Invalid API key' });
  }
  next();
}

module.exports = { authenticate, requireApiKey };
