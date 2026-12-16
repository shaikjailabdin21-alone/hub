import api, { extractErrorMessage } from './api';

export const getHubs = async () => {
  try {
    const response = await api.get('/hubs');
    return response.data?.data || [];
  } catch (error) {
    throw new Error(extractErrorMessage(error, 'Failed to fetch learning hubs.'));
  }
};

export const getHubById = async (idOrSlug) => {
  try {
    const response = await api.get(`/hubs/${encodeURIComponent(idOrSlug)}`);
    return response.data?.data;
  } catch (error) {
    throw new Error(extractErrorMessage(error, 'Failed to fetch hub details.'));
  }
};

export default {
  getHubs,
  getHubById,
};
