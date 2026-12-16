import api, { extractErrorMessage } from './api';

export const getProgress = async () => {
  try {
    const response = await api.get('/progress');
    return response.data.data;
  } catch (error) {
    throw new Error(extractErrorMessage(error, 'Failed to fetch progress data.'));
  }
};

export const updateProgress = async (progressData) => {
  try {
    const response = await api.post('/progress', progressData);
    return response.data.data;
  } catch (error) {
    throw new Error(extractErrorMessage(error, 'Failed to update progress.'));
  }
};

export default {
  getProgress,
  updateProgress,
};
