import api from './api';

export const calendarService = {
  async listEvents(params = {}) {
    const { data } = await api.get('/calendar/events', { params });
    return data;
  },
  async createEvent(payload) {
    const { data } = await api.post('/calendar/events', payload);
    return data;
  },
  async updateEvent(id, payload) {
    const { data } = await api.put(`/calendar/events/${id}`, payload);
    return data;
  },
  async setStatus(id, newStatus) {
    const { data } = await api.put(`/calendar/events/${id}/status`, null, {
      params: { new_status: newStatus },
    });
    return data;
  },
  async deleteEvent(id) {
    const { data } = await api.delete(`/calendar/events/${id}`);
    return data;
  },
  async notifications() {
    const { data } = await api.get('/calendar/notifications');
    return data;
  },
  async markRead(id) {
    const { data } = await api.put(`/calendar/notifications/${id}/read`);
    return data;
  },
  async markAllRead() {
    const { data } = await api.put('/calendar/notifications/read-all');
    return data;
  },
};
