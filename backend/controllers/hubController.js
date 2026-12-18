const Hub = require('../models/Hub');
const Topic = require('../models/Topic');

// @desc    Get all 5 Hubs
// @route   GET /api/hubs
// @access  Public
const getHubs = async (req, res) => {
  try {
    const [hubs, topicCounts] = await Promise.all([
      Hub.find().sort({ createdAt: 1 }).lean(),
      Topic.aggregate([{ $group: { _id: '$hubSlug', count: { $sum: 1 } } }]),
    ]);

    const countMap = new Map(topicCounts.map((item) => [item._id, item.count]));
    const hubsWithStats = hubs.map((hub) => ({
      ...hub,
      topicsCount: countMap.get(hub.slug) || hub.topicsCount,
    }));

    res.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=60');
    return res.status(200).json({
      success: true,
      count: hubsWithStats.length,
      data: hubsWithStats,
    });
  } catch (error) {
    console.error('[GetHubs Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch hubs.',
    });
  }
};

// @desc    Get single Hub by slug or ID
// @route   GET /api/hubs/:id
// @access  Public
const getHubById = async (req, res) => {
  try {
    const { id } = req.params;
    const hub = id.match(/^[0-9a-fA-F]{24}$/)
      ? await Hub.findById(id).lean()
      : await Hub.findOne({ slug: id.toLowerCase() }).lean();

    if (!hub) {
      return res.status(404).json({
        success: false,
        message: 'Hub not found.',
      });
    }

    const topics = await Topic.find({ hubSlug: hub.slug })
      .select('title slug category difficulty estimatedTime description')
      .lean();

    res.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=60');
    return res.status(200).json({
      success: true,
      data: {
        ...hub,
        topics,
        topicsCount: topics.length,
      },
    });
  } catch (error) {
    console.error('[GetHubById Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch hub details.',
    });
  }
};

module.exports = {
  getHubs,
  getHubById,
};
