import api, { extractErrorMessage } from './api';

let pendingProgressPromise = null;

export const getProgress = async () => {
  if (pendingProgressPromise) return pendingProgressPromise;

  pendingProgressPromise = api
    .get('/progress')
    .then((response) => response.data.data)
    .catch((error) => {
      throw new Error(extractErrorMessage(error, 'Failed to fetch progress data.'));
    })
    .finally(() => {
      pendingProgressPromise = null;
    });

  return pendingProgressPromise;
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
