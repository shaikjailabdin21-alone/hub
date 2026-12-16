import api, { extractErrorMessage } from './api';

const adminService = {
  getStats: async () => {
    try {
      const res = await api.get('/admin/stats');
      return res.data;
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Failed to fetch admin statistics.'));
    }
  },

  getUsers: async () => {
    try {
      const res = await api.get('/admin/users');
      return res.data;
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Failed to fetch registered users.'));
    }
  },

  getActivity: async (limit = 50) => {
    try {
      const res = await api.get(`/admin/activity?limit=${limit}`);
      return res.data;
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Failed to fetch platform activity.'));
    }
  },

  sendWeeklyReport: async () => {
    try {
      const res = await api.post('/admin/send-weekly-report');
      return res.data;
    } catch (error) {
      throw new Error(extractErrorMessage(error, 'Failed to dispatch weekly report.'));
    }
  },
};

export default adminService;
