const axios = require('axios');

const BASE = 'https://discord.com/api/v10';

const headers = () => ({
  Authorization: `Bot ${process.env.DISCORD_BOT_TOKEN}`,
  'Content-Type': 'application/json',
});

// ── Webhooks ──────────────────────────────────────────────────────────────────

async function sendWebhook(url, embed) {
  if (!url) return;
  try {
    await axios.post(url, { embeds: [embed] });
  } catch (err) {
    console.error('[WEBHOOK]', err.response?.data || err.message);
  }
}

function applicationEmbed(app, status) {
  const colors = { pending: 0xf59e0b, accepted: 0x22c55e, denied: 0xef4444 };
  return {
    title: `📋 Application ${status.charAt(0).toUpperCase() + status.slice(1)}`,
    color: colors[status] || 0x6366f1,
    fields: [
      { name: 'Applicant', value: app.name || 'Unknown', inline: true },
      { name: 'Discord',   value: app.discordUsername || 'N/A', inline: true },
      { name: 'Role',      value: app.applyingFor || 'N/A', inline: true },
      { name: 'Email',     value: app.email || 'N/A', inline: false },
    ],
    timestamp: new Date().toISOString(),
    footer: { text: 'Staff Management System' },
  };
}

function reportEmbed(report) {
  return {
    title: '🚨 New Report Submitted',
    color: 0xef4444,
    fields: [
      { name: 'Reported User', value: report.reportedUser || 'Unknown', inline: true },
      { name: 'Reporter',      value: report.reporterName || 'Anonymous', inline: true },
      { name: 'Reason',        value: report.reason || 'No reason', inline: false },
    ],
    timestamp: new Date().toISOString(),
    footer: { text: 'Staff Management System' },
  };
}

function logEmbed(log) {
  return {
    title: `📝 ${log.type || 'System Log'}`,
    color: 0x6366f1,
    description: log.description || '',
    fields: log.fields || [],
    timestamp: new Date().toISOString(),
    footer: { text: `Actor: ${log.actorName || 'System'}` },
  };
}

function moderationEmbed(action) {
  const colors = { warn: 0xf59e0b, mute: 0xf97316, kick: 0xef4444, ban: 0x7f1d1d, timeout: 0xf59e0b, unban: 0x22c55e };
  return {
    title: `🔨 Moderation Action: ${action.type?.toUpperCase()}`,
    color: colors[action.type] || 0x6366f1,
    fields: [
      { name: 'Target',    value: action.targetTag  || 'Unknown', inline: true },
      { name: 'Moderator', value: action.moderator  || 'Unknown', inline: true },
      { name: 'Reason',    value: action.reason     || 'No reason', inline: false },
      ...(action.duration ? [{ name: 'Duration', value: action.duration, inline: true }] : []),
    ],
    timestamp: new Date().toISOString(),
  };
}

// ── Bot REST API helpers ──────────────────────────────────────────────────────

async function addRole(userId, roleId) {
  const url = `${BASE}/guilds/${process.env.DISCORD_GUILD_ID}/members/${userId}/roles/${roleId}`;
  await axios.put(url, {}, { headers: headers() });
}

async function removeRole(userId, roleId) {
  const url = `${BASE}/guilds/${process.env.DISCORD_GUILD_ID}/members/${userId}/roles/${roleId}`;
  await axios.delete(url, { headers: headers() });
}

async function kickMember(userId, reason = '') {
  const url = `${BASE}/guilds/${process.env.DISCORD_GUILD_ID}/members/${userId}`;
  await axios.delete(url, { headers: { ...headers(), 'X-Audit-Log-Reason': encodeURIComponent(reason) } });
}

async function banMember(userId, reason = '', deleteMessageDays = 0) {
  const url = `${BASE}/guilds/${process.env.DISCORD_GUILD_ID}/bans/${userId}`;
  await axios.put(url, { delete_message_days: deleteMessageDays, reason }, { headers: headers() });
}

async function unbanMember(userId) {
  const url = `${BASE}/guilds/${process.env.DISCORD_GUILD_ID}/bans/${userId}`;
  await axios.delete(url, { headers: headers() });
}

async function timeoutMember(userId, durationMs, reason = '') {
  const until = new Date(Date.now() + durationMs).toISOString();
  const url = `${BASE}/guilds/${process.env.DISCORD_GUILD_ID}/members/${userId}`;
  await axios.patch(url, { communication_disabled_until: until }, { headers: headers() });
}

async function sendDM(userId, content) {
  // Create DM channel first
  const dmRes = await axios.post(`${BASE}/users/@me/channels`, { recipient_id: userId }, { headers: headers() });
  const channelId = dmRes.data.id;
  await axios.post(`${BASE}/channels/${channelId}/messages`, { content }, { headers: headers() });
}

async function getGuildMember(userId) {
  const url = `${BASE}/guilds/${process.env.DISCORD_GUILD_ID}/members/${userId}`;
  const res = await axios.get(url, { headers: headers() });
  return res.data;
}

module.exports = {
  sendWebhook,
  applicationEmbed,
  reportEmbed,
  logEmbed,
  moderationEmbed,
  addRole,
  removeRole,
  kickMember,
  banMember,
  unbanMember,
  timeoutMember,
  sendDM,
  getGuildMember,
};
