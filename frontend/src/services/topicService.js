import api, { extractErrorMessage } from './api';
import { technicalTopics } from '../data/technicalData';
import { skillsList } from '../data/skillsData';

const TOPIC_ALIAS_TO_LOCAL = {
  'mongodb-and-database-design': 'database-design-crud',
  'computer-networks-osi-http': 'computer-networks-osi',
  'operating-systems-concurrency': 'operating-systems-processes',
  'ai-and-machine-learning-foundations': 'ai-ml-foundations',
};

const findLocalTechnicalTopic = (remoteTopic, requestedSlug) => {
  const candidates = [
    requestedSlug,
    remoteTopic?.slug,
    remoteTopic?.canonicalSlug,
    TOPIC_ALIAS_TO_LOCAL[remoteTopic?.slug],
    TOPIC_ALIAS_TO_LOCAL[remoteTopic?.canonicalSlug],
  ].filter(Boolean);

  return technicalTopics.find(
    (t) => candidates.includes(t.slug) || candidates.includes(t.id)
  );
};

export const getTopics = async (params = {}) => {
  try {
    const cleanParams = { ...params };
    if (cleanParams.category === 'All') delete cleanParams.category;
    if (cleanParams.hub === 'all') delete cleanParams.hub;

    const response = await api.get('/topics', { params: cleanParams });
    return response.data?.data || [];
  } catch (error) {
    throw new Error(extractErrorMessage(error, 'Failed to load topics from the server.'));
  }
};

export const getTopicById = async (idOrSlug) => {
  try {
    const response = await api.get(`/topics/${encodeURIComponent(idOrSlug)}`);
    const remoteData = response.data?.data;
    const local = findLocalTechnicalTopic(remoteData, idOrSlug);

    if (local) {
      return {
        ...local,
        ...remoteData,
        whatIsIt: local.whatIsIt || remoteData?.whatIsIt,
        deepDive: local.deepDive || remoteData?.deepDive,
        memoryAllocation: local.memoryAllocation || remoteData?.memoryAllocation,
        typesAndRules: local.typesAndRules || remoteData?.typesAndRules,
        codeExample: local.codeExample || remoteData?.codeExample,
        practiceQuestions: local.practiceQuestions || remoteData?.practiceQuestions,
        relatedTopics: local.relatedTopics || remoteData?.relatedTopics,
      };
    }

    return remoteData;
  } catch (error) {
    // Allow viewing local Skills Hub guides when not stored as Topic documents
    if (error.response?.status === 404) {
      const skillLocal = skillsList.find((s) => s.slug === idOrSlug || s.id === idOrSlug);
      if (skillLocal) {
        return {
          _id: skillLocal.id,
          id: skillLocal.id,
          title: skillLocal.title,
          slug: skillLocal.slug,
          category: skillLocal.category,
          difficulty: skillLocal.level || 'Intermediate',
          description: skillLocal.description,
          hubSlug: 'skills',
          whatIsIt: skillLocal.importance || skillLocal.description,
          simpleExplanation: skillLocal.beginnerExplanation,
          whereUsed: skillLocal.whereUsed,
          isCompleted: false,
        };
      }
    }
    throw new Error(extractErrorMessage(error, 'Topic not found or failed to load.'));
  }
};

export default {
  getTopics,
  getTopicById,
};
