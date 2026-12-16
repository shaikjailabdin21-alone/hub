const TOPIC_SLUG_ALIASES = {
  'database-design-crud': 'mongodb-and-database-design',
  'computer-networks-osi': 'computer-networks-osi-http',
  'operating-systems-processes': 'operating-systems-concurrency',
  'ai-ml-foundations': 'ai-and-machine-learning-foundations',
  'cybersecurity-auth-jwt': 'cybersecurity-authentication-jwt',
  'cloud-computing-aws': 'cloud-computing-aws-docker',
};

const REVERSE_TOPIC_ALIASES = Object.entries(TOPIC_SLUG_ALIASES).reduce((acc, [alias, canonical]) => {
  acc[canonical] = acc[canonical] || [];
  acc[canonical].push(alias);
  return acc;
}, {});

/**
 * Normalize a topic slug (including legacy/frontend aliases) to its canonical DB slug.
 * @param {string} rawSlug
 * @returns {string}
 */
const resolveTopicSlug = (rawSlug) => {
  const normalized = String(rawSlug || '').toLowerCase().trim();
  return TOPIC_SLUG_ALIASES[normalized] || normalized;
};

/**
 * Return all equivalent slug variants (canonical + aliases) for querying progress or topics.
 * @param {string} rawSlug
 * @returns {string[]}
 */
const getSlugVariants = (rawSlug) => {
  const normalized = String(rawSlug || '').toLowerCase().trim();
  const canonical = resolveTopicSlug(normalized);
  const aliases = REVERSE_TOPIC_ALIASES[canonical] || [];
  return Array.from(new Set([normalized, canonical, ...aliases]));
};

module.exports = {
  TOPIC_SLUG_ALIASES,
  resolveTopicSlug,
  getSlugVariants,
};
