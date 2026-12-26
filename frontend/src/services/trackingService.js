import api from './api';

export const trackingService = {
  async overview(params = {}) {
    const { data } = await api.get('/tracking/overview', { params });
    return data;
  },
  async sixMonthSummary() {
    const { data } = await api.get('/tracking/six-month-summary');
    return data;
  },
  async monthlyComparison(params = {}) {
    const { data } = await api.get('/tracking/monthly-comparison', { params });
    return data;
  },
  async listTargets() {
    const { data } = await api.get('/tracking/targets');
    return data;
  },
  async saveTarget(payload) {
    const { data } = await api.post('/tracking/targets', payload);
    return data;
  },
  async updateTarget(id, payload) {
    const { data } = await api.put(`/tracking/targets/${id}`, payload);
    return data;
  },
  async deleteTarget(id) {
    const { data } = await api.delete(`/tracking/targets/${id}`);
    return data;
  },
  async suggestions(params = {}) {
    const { data } = await api.get('/tracking/suggestions', { params });
    return data;
  },
  async updateSuggestionStatus(id, payload) {
    const { data } = await api.put(`/tracking/suggestions/${encodeURIComponent(id)}/status`, payload);
    return data;
  },
  async history(months = 12) {
    const { data } = await api.get('/tracking/history', { params: { months } });
    return data;
  },
};
