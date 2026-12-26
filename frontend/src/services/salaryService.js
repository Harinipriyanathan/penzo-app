import api from './api';

export const salaryService = {
  async list(params = {}) {
    const { data } = await api.get('/salary', { params });
    return data;
  },
  async get(id) {
    const { data } = await api.get(`/salary/${id}`);
    return data;
  },
  async summary(params = {}) {
    const { data } = await api.get('/salary/summary', { params });
    return data;
  },
  async create(payload) {
    const { data } = await api.post('/salary', payload);
    return data;
  },
  async update(id, payload) {
    const { data } = await api.put(`/salary/${id}`, payload);
    return data;
  },
  async remove(id) {
    const { data } = await api.delete(`/salary/${id}`);
    return data;
  },
};
