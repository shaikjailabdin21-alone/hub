import api, { extractErrorMessage } from './api';

const careerService = {
  getProfile: async () => {
    try {
      const res = await api.get('/career/profile');
      return res.data?.data || null;
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Failed to load career profile.'));
    }
  },

  updateProfile: async (data) => {
    try {
      const res = await api.put('/career/profile', data);
      return res.data?.data || data;
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Failed to save career profile.'));
    }
  },
};

export default careerService;
