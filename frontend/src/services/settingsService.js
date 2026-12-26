import api from './api';

export const settingsService = {
  async get() {
    const { data } = await api.get('/settings');
    return data;
  },
  async update(payload) {
    const { data } = await api.put('/settings', payload);
    return data;
  },
  async getProfile() {
    const { data } = await api.get('/settings/profile');
    return data;
  },
  async updateProfile(payload) {
    const { data } = await api.put('/settings/profile', payload);
    return data;
  },
  async getNotifications() {
    const { data } = await api.get('/settings/notifications');
    return data;
  },
  async updateNotifications(payload) {
    const { data } = await api.put('/settings/notifications', payload);
    return data;
  },
  async listBankAccounts() {
    const { data } = await api.get('/settings/bank-accounts');
    return data;
  },
  async addBankAccount(payload) {
    const { data } = await api.post('/settings/bank-accounts', payload);
    return data;
  },
  async deleteBankAccount(id) {
    const { data } = await api.delete(`/settings/bank-accounts/${id}`);
    return data;
  },
  async listCards() {
    const { data } = await api.get('/settings/cards');
    return data;
  },
  async addCard(payload) {
    const { data } = await api.post('/settings/cards', payload);
    return data;
  },
  async deleteCard(id) {
    const { data } = await api.delete(`/settings/cards/${id}`);
    return data;
  },
  async weeklySummary() {
    const { data } = await api.get('/settings/weekly-summary');
    return data;
  },
  async exportBackup() {
    const { data } = await api.get('/settings/backup');
    return data;
  },
  async restoreBackup(jsonData) {
    const { data } = await api.post('/settings/restore', jsonData);
    return data;
  },
};
