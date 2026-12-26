import api from './api';

export const savingsService = {
  async overview() {
    const { data } = await api.get('/savings/overview');
    return data;
  },
  async listGoals() {
    const { data } = await api.get('/savings/goals');
    return data;
  },
  async createGoal(payload) {
    const { data } = await api.post('/savings/goals', payload);
    return data;
  },
  async updateGoal(id, payload) {
    const { data } = await api.put(`/savings/goals/${id}`, payload);
    return data;
  },
  async deleteGoal(id) {
    const { data } = await api.delete(`/savings/goals/${id}`);
    return data;
  },
  async listEntries(goalId) {
    const { data } = await api.get('/savings/entries', { params: goalId ? { goal_id: goalId } : {} });
    return data;
  },
  async addEntry(payload) {
    const { data } = await api.post('/savings/entries', payload);
    return data;
  },
};
