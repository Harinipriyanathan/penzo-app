import api from './api';

export const dashboardService = {
  async overview(params = {}) {
    const { data } = await api.get('/dashboard/overview', { params });
    return data;
  },
};
