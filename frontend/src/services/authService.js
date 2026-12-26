import api, { setStoredToken } from './api';

export const authService = {
  async register(payload) {
    const { data } = await api.post('/auth/register', payload);
    setStoredToken(data.access_token);
    return data;
  },

  async login(payload) {
    const { data } = await api.post('/auth/login', payload);
    setStoredToken(data.access_token);
    return data;
  },

  async logout() {
    try {
      await api.post('/auth/logout');
    } finally {
      setStoredToken(null);
    }
  },

  async me() {
    const { data } = await api.get('/auth/me');
    return data;
  },

  async recover(payload) {
    const { data } = await api.post('/auth/recovery', payload);
    return data;
  },

  async changePassword(payload) {
    const { data } = await api.post('/auth/change-password', payload);
    return data;
  },

  async listSessions() {
    const { data } = await api.get('/auth/sessions');
    return data;
  },

  async revokeSession(sessionId) {
    const { data } = await api.delete(`/auth/sessions/${sessionId}`);
    return data;
  },

  async regenerateRecoveryCodes() {
    const { data } = await api.post('/auth/recovery-codes/regenerate');
    return data;
  },

  async listPasskeys() {
    const { data } = await api.get('/auth/passkeys');
    return data;
  },

  async addPasskey(payload) {
    const { data } = await api.post('/auth/passkeys', payload);
    return data;
  },

  async deletePasskey(id) {
    const { data } = await api.delete(`/auth/passkeys/${id}`);
    return data;
  },
};
