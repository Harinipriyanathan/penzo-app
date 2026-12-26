import api from './api';

export const loanService = {
  async list() {
    const { data } = await api.get('/loans');
    return data;
  },
  async get(id) {
    const { data } = await api.get(`/loans/${id}`);
    return data;
  },
  async categories() {
    const { data } = await api.get('/loans/categories');
    return data;
  },
  async summary() {
    const { data } = await api.get('/loans/summary');
    return data;
  },
  async create(payload) {
    const { data } = await api.post('/loans', payload);
    return data;
  },
  async update(id, payload) {
    const { data } = await api.put(`/loans/${id}`, payload);
    return data;
  },
  async remove(id) {
    const { data } = await api.delete(`/loans/${id}`);
    return data;
  },
  async listEmi(loanId) {
    const { data } = await api.get('/emi', { params: loanId ? { loan_id: loanId } : {} });
    return data;
  },
  async recordEmi(payload) {
    const { data } = await api.post('/emi', payload);
    return data;
  },
  async updateEmi(id, payload) {
    const { data } = await api.put(`/emi/${id}`, payload);
    return data;
  },
  async deleteEmi(id) {
    const { data } = await api.delete(`/emi/${id}`);
    return data;
  },
};
