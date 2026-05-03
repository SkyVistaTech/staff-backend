const router = require('express').Router();
const { requireApiKey } = require('../middleware/auth');
const { isEmailBlacklisted, createApplication, createReport, createLog } = require('../services/firebaseService');
const { sendWebhook, applicationEmbed, reportEmbed } = require('../services/discordService');

/**
 * POST /api/forms/application
 * Called by Google Apps Script when a staff application form is submitted.
 * Requires x-api-key header matching FORMS_API_KEY env var.
 *
 * Expected body:
 * {
 *   name, email, age, discordUsername, discordId?,
 *   applyingFor, experience, timezone, availability, whyJoin
 * }
 */
router.post('/application', requireApiKey, async (req, res) => {
  try {
    const { email, name } = req.body;

    if (!email || !name) return res.status(400).json({ error: 'Missing required fields' });

    // Blacklist check
    if (await isEmailBlacklisted(email)) {
      await createLog({
        type:        'blacklist',
        description: `Blacklisted email attempted application: ${email}`,
        actorName:   'System',
      });
      return res.status(200).json({ message: 'Submission rejected (blacklisted)' });
    }

    const app = await createApplication({ ...req.body, source: 'google_forms' });

    // Notify Discord
    await sendWebhook(process.env.DISCORD_WEBHOOK_APPLICATIONS, applicationEmbed(app, 'pending'));

    await createLog({
      type:        'application',
      description: `New application from ${name} (${email})`,
      actorName:   'System',
      targetName:  name,
    });

    res.status(201).json({ message: 'Application received', id: app.id });
  } catch (err) {
    console.error('[FORMS/APPLICATION]', err);
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/forms/report
 * Called by Google Apps Script when a report form is submitted.
 *
 * Expected body:
 * {
 *   reporterName, reporterEmail, reporterDiscord?,
 *   reportedUser, reportedDiscord?, reason, evidence?, serverName?
 * }
 */
router.post('/report', requireApiKey, async (req, res) => {
  try {
    const { reporterEmail, reporterName } = req.body;

    if (!reporterName) return res.status(400).json({ error: 'Missing required fields' });

    // Blacklist check on reporter email
    if (reporterEmail && await isEmailBlacklisted(reporterEmail)) {
      return res.status(200).json({ message: 'Submission rejected (blacklisted)' });
    }

    const report = await createReport({ ...req.body, source: 'google_forms' });

    await sendWebhook(process.env.DISCORD_WEBHOOK_REPORTS, reportEmbed(report));

    await createLog({
      type:        'report',
      description: `New report submitted by ${reporterName}`,
      actorName:   'System',
    });

    res.status(201).json({ message: 'Report received', id: report.id });
  } catch (err) {
    console.error('[FORMS/REPORT]', err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
