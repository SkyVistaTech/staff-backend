const { db, admin } = require('../config/firebase');
const { v4: uuidv4 } = require('uuid');

// ── Logging ───────────────────────────────────────────────────────────────────

async function createLog({ type, description, actorId, actorName, targetId, targetName, fields = {}, guildId }) {
  const log = {
    id: uuidv4(),
    type,
    description,
    actorId:    actorId    || 'system',
    actorName:  actorName  || 'System',
    targetId:   targetId   || null,
    targetName: targetName || null,
    fields,
    guildId:    guildId    || process.env.DISCORD_GUILD_ID,
    timestamp:  admin.firestore.FieldValue.serverTimestamp(),
  };
  await db.collection('logs').doc(log.id).set(log);
  return log;
}

// ── Users ─────────────────────────────────────────────────────────────────────

async function getUser(uid) {
  const doc = await db.collection('users').doc(uid).get();
  return doc.exists ? { id: doc.id, ...doc.data() } : null;
}

async function upsertUser(uid, data) {
  const ref = db.collection('users').doc(uid);
  await ref.set(data, { merge: true });
}

async function getAllUsers() {
  const snap = await db.collection('users').orderBy('createdAt', 'desc').get();
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

// ── Applications ──────────────────────────────────────────────────────────────

async function createApplication(data) {
  const id = uuidv4();
  const app = {
    ...data,
    id,
    status: 'pending',
    submittedAt: admin.firestore.FieldValue.serverTimestamp(),
    reviewedAt:  null,
    reviewedBy:  null,
  };
  await db.collection('applications').doc(id).set(app);
  return app;
}

async function getApplications(status) {
  let query = db.collection('applications').orderBy('submittedAt', 'desc');
  if (status) query = query.where('status', '==', status);
  const snap = await query.get();
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

async function updateApplication(id, data) {
  await db.collection('applications').doc(id).update({
    ...data,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });
}

// ── Reports ───────────────────────────────────────────────────────────────────

async function createReport(data) {
  const id = uuidv4();
  const report = {
    ...data,
    id,
    status: 'open',
    submittedAt: admin.firestore.FieldValue.serverTimestamp(),
    resolvedAt:  null,
    resolvedBy:  null,
  };
  await db.collection('reports').doc(id).set(report);
  return report;
}

async function getReports(status) {
  let query = db.collection('reports').orderBy('submittedAt', 'desc');
  if (status) query = query.where('status', '==', status);
  const snap = await query.get();
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

async function updateReport(id, data) {
  await db.collection('reports').doc(id).update({
    ...data,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });
}

// ── Blacklist ─────────────────────────────────────────────────────────────────

async function isEmailBlacklisted(email) {
  const snap = await db.collection('blacklist')
    .where('email', '==', email.toLowerCase())
    .where('active', '==', true)
    .limit(1)
    .get();
  return !snap.empty;
}

async function getBlacklist() {
  const snap = await db.collection('blacklist').orderBy('addedAt', 'desc').get();
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

async function addToBlacklist(data) {
  const id = uuidv4();
  const entry = {
    ...data,
    id,
    email:   data.email.toLowerCase(),
    active:  true,
    addedAt: admin.firestore.FieldValue.serverTimestamp(),
  };
  await db.collection('blacklist').doc(id).set(entry);
  return entry;
}

async function updateBlacklist(id, data) {
  await db.collection('blacklist').doc(id).update({
    ...data,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });
}

// ── Roles ─────────────────────────────────────────────────────────────────────

async function getRoles() {
  const snap = await db.collection('roles').orderBy('level', 'desc').get();
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

async function upsertRole(id, data) {
  await db.collection('roles').doc(id).set(data, { merge: true });
}

// ── Settings ──────────────────────────────────────────────────────────────────

async function getSetting(key) {
  const doc = await db.collection('settings').doc(key).get();
  return doc.exists ? doc.data() : null;
}

async function setSetting(key, data) {
  await db.collection('settings').doc(key).set(data, { merge: true });
}

// ── Logs ──────────────────────────────────────────────────────────────────────

async function getLogs({ type, userId, limit = 100 } = {}) {
  let query = db.collection('logs').orderBy('timestamp', 'desc').limit(limit);
  if (type)   query = db.collection('logs').where('type', '==', type).orderBy('timestamp', 'desc').limit(limit);
  if (userId) query = db.collection('logs').where('actorId', '==', userId).orderBy('timestamp', 'desc').limit(limit);
  const snap = await query.get();
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

module.exports = {
  createLog, getUser, upsertUser, getAllUsers,
  createApplication, getApplications, updateApplication,
  createReport, getReports, updateReport,
  isEmailBlacklisted, getBlacklist, addToBlacklist, updateBlacklist,
  getRoles, upsertRole,
  getSetting, setSetting,
  getLogs,
};
