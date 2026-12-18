const cron = require('node-cron');
const User = require('../models/User');
const Activity = require('../models/Activity');
const { sendWeeklyReport } = require('./emailService');

/**
 * Calculate real weekly statistics from DB
 */
const generateWeeklyStats = async () => {
  const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [[userStats], moduleCounts] = await Promise.all([
    User.aggregate([
      {
        $group: {
          _id: null,
          totalUsers: { $sum: 1 },
          newUsersThisWeek: { $sum: { $cond: [{ $gte: ['$createdAt', oneWeekAgo] }, 1, 0] } },
          activeUsers: { $sum: { $cond: [{ $gte: ['$lastActive', oneWeekAgo] }, 1, 0] } },
          totalLogins: { $sum: '$loginCount' },
        },
      },
    ]),
    Activity.aggregate([
      { $match: { createdAt: { $gte: oneWeekAgo } } },
      { $group: { _id: '$module', count: { $sum: 1 } } },
    ]),
  ]);

  const moduleMap = new Map(moduleCounts.map((m) => [m._id, m.count]));
  const u = userStats || {};

  return {
    totalUsers: u.totalUsers || 0,
    newUsersThisWeek: u.newUsersThisWeek || 0,
    activeUsers: u.activeUsers || 0,
    totalLogins: u.totalLogins || 0,
    projectViews: moduleMap.get('Project Hub') || 0,
    codingActivity: moduleMap.get('Coding Hub') || 0,
    technicalHubActivity: moduleMap.get('Technical Hub') || 0,
    developerToolsActivity: moduleMap.get('Developer Tools') || 0,
    careerHubActivity: moduleMap.get('Career Hub') || 0,
    generatedAt: new Date(),
  };
};

let weeklyCronTask = null;

/**
 * Initialize weekly scheduled cron job (Runs every Monday at 09:00 AM).
 * Guarded so it registers only once even if called multiple times.
 */
const initWeeklyCron = () => {
  if (weeklyCronTask) {
    console.log('[Scheduler] Weekly Admin Report Cron already initialized; skipping duplicate registration.');
    return weeklyCronTask;
  }

  // Cron format: minute hour day-of-month month day-of-week (1 = Monday)
  weeklyCronTask = cron.schedule('0 9 * * 1', async () => {
    console.log('[Scheduler] Executing scheduled weekly admin report job...');
    try {
      const stats = await generateWeeklyStats();
      await sendWeeklyReport(stats);
      console.log('[Scheduler] Scheduled weekly admin report dispatched successfully.');
    } catch (err) {
      console.error('[Scheduler] Error running weekly report job:', err.message);
    }
  });

  console.log('[Scheduler] Weekly Admin Report Cron initialized (Every Monday at 09:00 AM).');
  return weeklyCronTask;
};

/**
 * Stop weekly scheduled cron job cleanly on shutdown.
 */
const stopWeeklyCron = () => {
  if (weeklyCronTask) {
    weeklyCronTask.stop();
    weeklyCronTask = null;
    console.log('[Scheduler] Weekly Admin Report Cron stopped.');
  }
};

module.exports = {
  initWeeklyCron,
  stopWeeklyCron,
  generateWeeklyStats,
};
