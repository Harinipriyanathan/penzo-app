import api from './api';

export const expenseService = {
  async list(params = {}) {
    const { data } = await api.get('/expenses', { params });
    return data;
  },
  async summary(params = {}) {
    const { data } = await api.get('/expenses/summary', { params });
    return data;
  },
  async categories(params = {}) {
    const { data } = await api.get('/expenses/categories', { params });
    return data;
  },
  async categoryDetails(id) {
    const { data } = await api.get(`/expenses/categories/${id}/details`);
    return data;
  },
  async createCategory(payload) {
    const { data } = await api.post('/expenses/categories', payload);
    return data;
  },
  async updateCategory(id, payload) {
    const { data } = await api.put(`/expenses/categories/${id}`, payload);
    return data;
  },
  async create(payload) {
    const { data } = await api.post('/expenses', payload);
    return data;
  },
  async update(id, payload) {
    const { data } = await api.put(`/expenses/${id}`, payload);
    return data;
  },
  async remove(id) {
    const { data } = await api.delete(`/expenses/${id}`);
    return data;
  },
};
