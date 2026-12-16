const Topic = require('../models/Topic');
const Progress = require('../models/Progress');
const { resolveTopicSlug, getSlugVariants } = require('../config/topicAliases');

// @desc    Get all Topics (supports filter by hub, category, search)
// @route   GET /api/topics
// @access  Public / Optional Auth
const getTopics = async (req, res) => {
  try {
    const { hub, category, difficulty, search } = req.query;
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

    const topics = await Topic.find(filter).sort({ category: 1, title: 1 });

    // If user is authenticated, attach their completion status
    let topicsWithProgress = topics.map((t) => t.toObject());
    if (req.user) {
      const userProgress = await Progress.find({ user: req.user._id });
      const completedSet = new Set();
      userProgress.forEach((p) => {
        if (p.completed) {
          getSlugVariants(p.topicSlug).forEach((v) => completedSet.add(v));
        }
      });

      topicsWithProgress = topicsWithProgress.map((topic) => ({
        ...topic,
        isCompleted: completedSet.has(topic.slug),
      }));
    }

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
    let topic;

    if (id.match(/^[0-9a-fA-F]{24}$/)) {
      topic = await Topic.findById(id);
    } else {
      const variants = getSlugVariants(id);
      topic = await Topic.findOne({ slug: { $in: variants } });
    }

    if (!topic) {
      return res.status(404).json({
        success: false,
        message: 'Topic not found.',
      });
    }

    let isCompleted = false;
    let quizScore = null;

    if (req.user) {
      const progress = await Progress.findOne({
        user: req.user._id,
        topicSlug: { $in: getSlugVariants(topic.slug) },
      });
      if (progress) {
        isCompleted = progress.completed;
        quizScore = progress.quizScore;
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        ...topic.toObject(),
        canonicalSlug: resolveTopicSlug(topic.slug),
        isCompleted,
        quizScore,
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
