import api, { extractErrorMessage } from './api';

let cachedCareerProfile = null;
let cachedCareerAt = 0;
let pendingCareerPromise = null;
const CAREER_CACHE_TTL_MS = 30000;

const careerService = {
  getProfile: async (forceRefresh = false) => {
    if (!forceRefresh && cachedCareerProfile && Date.now() - cachedCareerAt < CAREER_CACHE_TTL_MS) {
      return cachedCareerProfile;
    }
    if (!forceRefresh && pendingCareerPromise) {
      return pendingCareerPromise;
    }

    pendingCareerPromise = api
      .get('/career/profile')
      .then((res) => {
        const data = res.data?.data || null;
        cachedCareerProfile = data;
        cachedCareerAt = Date.now();
        return data;
      })
      .catch((error) => {
        throw new Error(extractErrorMessage(error, 'Failed to load career profile.'));
      })
      .finally(() => {
        pendingCareerPromise = null;
      });

    return pendingCareerPromise;
  },

  updateProfile: async (data) => {
    try {
      const res = await api.put('/career/profile', data);
      const saved = res.data?.data || data;
      cachedCareerProfile = saved;
      cachedCareerAt = Date.now();
      return saved;
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Failed to save career profile.'));
    }
  },

  clearCache: () => {
    cachedCareerProfile = null;
    cachedCareerAt = 0;
    pendingCareerPromise = null;
  },
};

export default careerService;
