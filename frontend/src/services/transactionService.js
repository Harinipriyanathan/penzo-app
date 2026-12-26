import api from './api';

export const transactionService = {
  async list(params = {}) {
    const { data } = await api.get('/transactions', { params });
    return data;
  },
  async summary(params = {}) {
    const { data } = await api.get('/transactions/summary', { params });
    return data;
  },
  async create(payload) {
    const { data } = await api.post('/transactions', payload);
    return data;
  },
  async update(id, payload) {
    const { data } = await api.put(`/transactions/${id}`, payload);
    return data;
  },
  async remove(id) {
    const { data } = await api.delete(`/transactions/${id}`);
    return data;
  },
  async convertToExpense(id, payload) {
    const { data } = await api.post(`/transactions/${id}/convert-to-expense`, payload);
    return data;
  },
};
