import api, { extractErrorMessage } from './api';

export const getQuizzes = async (params = {}) => {
  try {
    const response = await api.get('/quizzes', { params });
    return response.data?.data || [];
  } catch (error) {
    throw new Error(extractErrorMessage(error, 'Failed to fetch quizzes.'));
  }
};

export const getQuizById = async (idOrSlug) => {
  try {
    const response = await api.get(`/quizzes/${encodeURIComponent(idOrSlug)}`);
    return response.data?.data;
  } catch (error) {
    throw new Error(extractErrorMessage(error, 'Quiz not found for this topic.'));
  }
};

export const submitQuiz = async (idOrSlug, answers) => {
  try {
    const response = await api.post(`/quizzes/${encodeURIComponent(idOrSlug)}/submit`, { answers });
    return response.data?.data;
  } catch (error) {
    throw new Error(extractErrorMessage(error, 'Failed to submit quiz answers.'));
  }
};

export default {
  getQuizzes,
  getQuizById,
  submitQuiz,
};
