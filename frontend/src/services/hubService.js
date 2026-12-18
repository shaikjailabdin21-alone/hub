import api, { extractErrorMessage } from './api';

const HUBS_CACHE_TTL_MS = 120000;
let cachedHubs = null;
let cachedHubsAt = 0;
let pendingHubsPromise = null;

export const getHubs = async (forceRefresh = false) => {
  if (!forceRefresh && cachedHubs && Date.now() - cachedHubsAt < HUBS_CACHE_TTL_MS) {
    return cachedHubs;
  }
  if (!forceRefresh && pendingHubsPromise) {
    return pendingHubsPromise;
  }

  pendingHubsPromise = api
    .get('/hubs')
    .then((response) => {
      const data = response.data?.data || [];
      cachedHubs = data;
      cachedHubsAt = Date.now();
      return data;
    })
    .catch((error) => {
      throw new Error(extractErrorMessage(error, 'Failed to fetch learning hubs.'));
    })
    .finally(() => {
      pendingHubsPromise = null;
    });

  return pendingHubsPromise;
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
