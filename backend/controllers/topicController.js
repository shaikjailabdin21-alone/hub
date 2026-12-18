const Topic = require('../models/Topic');
const Progress = require('../models/Progress');
const { resolveTopicSlug, getSlugVariants } = require('../config/topicAliases');

// @desc    Get all Topics (supports filter by hub, category, search)
// @route   GET /api/topics
// @access  Public / Optional Auth
const getTopics = async (req, res) => {
  try {
    const { hub, category, difficulty, search, full } = req.query;
    const filter = {};

    if (hub && hub.toLowerCase() !== 'all') {
      filter.hubSlug = hub.toLowerCase();
    }
    if (category && category !== 'All') {
      if (category === 'DSA') {
        filter.category = { $in: ['DSA', 'Data Structures & Algorithms'] };
      } else if (category === 'AI & ML') {
        filter.category = { $in: ['AI & ML', 'AI & Machine Learning'] };
      } else if (category === 'Software Engineering') {
        filter.category = {
          $in: [
            'Software Engineering',
            'Programming Fundamentals',
            'Cloud Computing',
            'Cybersecurity',
          ],
        };
      } else {
        filter.category = category;
      }
    }
    if (difficulty && difficulty !== 'All') {
      filter.difficulty = difficulty;
    }
    if (search) {
      const escapedSearch = String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { title: { $regex: escapedSearch, $options: 'i' } },
        { description: { $regex: escapedSearch, $options: 'i' } },
        { category: { $regex: escapedSearch, $options: 'i' } },
      ];
    }

    const topicQuery = Topic.find(filter).sort({ category: 1, title: 1 });
    if (full !== 'true') {
      topicQuery.select('title slug hub hubSlug category difficulty estimatedTime description relatedTopics');
    }

    const [topics, userProgress] = await Promise.all([
      topicQuery.lean(),
      req.user
        ? Progress.find({ user: req.user._id, completed: true }).select('topicSlug').lean()
        : Promise.resolve(null),
    ]);

    let topicsWithProgress = topics;
    if (userProgress) {
      const completedSet = new Set();
      userProgress.forEach((p) => {
        getSlugVariants(p.topicSlug).forEach((v) => completedSet.add(v));
      });

      topicsWithProgress = topics.map((topic) => ({
        ...topic,
        isCompleted: completedSet.has(topic.slug),
      }));
    }

    res.set(
      'Cache-Control',
      req.user ? 'private, max-age=60' : 'public, max-age=180, stale-while-revalidate=60'
    );
    return res.status(200).json({
      success: true,
      count: topicsWithProgress.length,
      data: topicsWithProgress,
    });
  } catch (error) {
    console.error('[GetTopics Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch topics.',
    });
  }
};

// @desc    Get single Topic by slug or ID
// @route   GET /api/topics/:id
// @access  Public / Optional Auth
const getTopicById = async (req, res) => {
  try {
    const { id } = req.params;
    const isObjId = /^[0-9a-fA-F]{24}$/.test(id);
    const topicPromise = isObjId
      ? Topic.findById(id).lean()
      : Topic.findOne({ slug: { $in: getSlugVariants(id) } }).lean();

    const progressPromise = !isObjId && req.user
      ? Progress.findOne({
          user: req.user._id,
          topicSlug: { $in: getSlugVariants(id) },
        })
          .select('completed quizScore')
          .lean()
      : Promise.resolve(null);

    const [topic, prefetchedProgress] = await Promise.all([topicPromise, progressPromise]);

    if (!topic) {
      return res.status(404).json({
        success: false,
        message: 'Topic not found.',
      });
    }

    let progress = prefetchedProgress;
    if (isObjId && req.user) {
      progress = await Progress.findOne({
        user: req.user._id,
        topicSlug: { $in: getSlugVariants(topic.slug) },
      })
        .select('completed quizScore')
        .lean();
    }

    return res.status(200).json({
      success: true,
      data: {
        ...topic,
        canonicalSlug: resolveTopicSlug(topic.slug),
        isCompleted: Boolean(progress?.completed),
        quizScore: progress?.quizScore ?? null,
      },
    });
  } catch (error) {
    console.error('[GetTopicById Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch topic details.',
    });
  }
};

module.exports = {
  getTopics,
  getTopicById,
};
