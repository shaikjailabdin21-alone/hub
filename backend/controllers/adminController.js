const User = require('../models/User');
const Activity = require('../models/Activity');
const Project = require('../models/Project');
const { generateWeeklyStats } = require('../services/schedulerService');
const { sendWeeklyReport } = require('../services/emailService');

// @desc    Get real platform statistics for Admin Dashboard
// @route   GET /api/admin/stats
// @access  Private (Admin only)
const getAdminStats = async (req, res) => {
  try {
    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    // Build exact 7-day boundaries for single-pass aggregation
    const dayWindows = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const nextD = new Date(d);
      nextD.setDate(d.getDate() + 1);
      dayWindows.push({
        key: `day_${6 - i}`,
        start: d,
        end: nextD,
        dateLabel: d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
      });
    }

    const dailyFacet = {};
    dayWindows.forEach((w) => {
      dailyFacet[w.key] = [
        { $match: { createdAt: { $gte: w.start, $lt: w.end } } },
        {
          $group: {
            _id: null,
            totalActivity: { $sum: 1 },
            logins: { $sum: { $cond: [{ $eq: ['$type', 'login'] }, 1, 0] } },
          },
        },
      ];
    });

    const [[userAgg], [activityAgg], totalProjects] = await Promise.all([
      User.aggregate([
        {
          $group: {
            _id: null,
            totalRegisteredUsers: { $sum: 1 },
            newUsersToday: { $sum: { $cond: [{ $gte: ['$createdAt', oneDayAgo] }, 1, 0] } },
            newUsersThisWeek: { $sum: { $cond: [{ $gte: ['$createdAt', oneWeekAgo] }, 1, 0] } },
            activeUsers: { $sum: { $cond: [{ $gte: ['$lastActive', thirtyDaysAgo] }, 1, 0] } },
            dailyUsers: { $sum: { $cond: [{ $gte: ['$lastActive', oneDayAgo] }, 1, 0] } },
            weeklyUsers: { $sum: { $cond: [{ $gte: ['$lastActive', oneWeekAgo] }, 1, 0] } },
            totalLogins: { $sum: '$loginCount' },
          },
        },
      ]),
      Activity.aggregate([
        {
          $facet: {
            byModule: [{ $group: { _id: '$module', count: { $sum: 1 } } }],
            ...dailyFacet,
          },
        },
      ]),
      Project.estimatedDocumentCount(),
    ]);

    const moduleCountMap = new Map(
      (activityAgg?.byModule || []).map((entry) => [entry._id, entry.count])
    );

    const last7Days = dayWindows.map((w) => {
      const bucket = activityAgg?.[w.key]?.[0];
      return {
        date: w.dateLabel,
        totalActivity: bucket?.totalActivity || 0,
        logins: bucket?.logins || 0,
      };
    });

    const u = userAgg || {};
    const activeUsers = u.activeUsers || 0;

    return res.status(200).json({
      success: true,
      data: {
        totalRegisteredUsers: u.totalRegisteredUsers || 0,
        newUsersToday: u.newUsersToday || 0,
        newUsersThisWeek: u.newUsersThisWeek || 0,
        activeUsers,
        totalLogins: u.totalLogins || 0,
        dailyUsers: u.dailyUsers || 0,
        weeklyUsers: u.weeklyUsers || 0,
        monthlyUsers: activeUsers,
        technicalHubUsage: moduleCountMap.get('Technical Hub') || 0,
        codingHubUsage: moduleCountMap.get('Coding Hub') || 0,
        developerToolsUsage: moduleCountMap.get('Developer Tools') || 0,
        projectViews: moduleCountMap.get('Project Hub') || 0,
        careerHubUsage: moduleCountMap.get('Career Hub') || 0,
        totalProjects,
        chartData: last7Days,
      },
    });
  } catch (error) {
    console.error('[GetAdminStats Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to aggregate admin statistics.',
    });
  }
};

// @desc    Get registered users with activity metrics
// @route   GET /api/admin/users
// @access  Private (Admin only)
const getAdminUsers = async (req, res) => {
  try {
    const users = await User.find()
      .select('-password -careerProfile -resetPasswordToken -resetPasswordExpire')
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: users.length,
      data: users,
    });
  } catch (error) {
    console.error('[GetAdminUsers Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve registered users list.',
    });
  }
};

// @desc    Get real platform activity stream
// @route   GET /api/admin/activity
// @access  Private (Admin only)
const getAdminActivity = async (req, res) => {
  try {
    const limit = parseInt(req.query.limit, 10) || 50;
    const activities = await Activity.find()
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate('user', 'name email branch role')
      .lean();

    return res.status(200).json({
      success: true,
      count: activities.length,
      data: activities,
    });
  } catch (error) {
    console.error('[GetAdminActivity Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve activity stream.',
    });
  }
};

// @desc    Dispatch weekly admin report on demand
// @route   POST /api/admin/send-weekly-report
// @access  Private (Admin only)
const triggerWeeklyReport = async (req, res) => {
  try {
    const stats = await generateWeeklyStats();
    const result = await sendWeeklyReport(stats);

    return res.status(200).json({
      success: true,
      message: 'Weekly platform report generated and dispatched to ' + (process.env.ADMIN_EMAIL || 'shaikjailabdin21@gmail.com'),
      result,
      stats,
    });
  } catch (error) {
    console.error('[TriggerWeeklyReport Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to send weekly report: ' + error.message,
    });
  }
};

module.exports = {
  getAdminStats,
  getAdminUsers,
  getAdminActivity,
  triggerWeeklyReport,
};
