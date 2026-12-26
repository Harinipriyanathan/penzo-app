import api from './api';

export const attachmentService = {
  async list(entityType, entityId) {
    const { data } = await api.get(`/attachments/${entityType}/${entityId}`);
    return data.items || [];
  },

  async upload(entityType, entityId, file) {
    const formData = new FormData();
    formData.append('file', file);
    const { data } = await api.post(`/attachments/${entityType}/${entityId}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },

  async fetchBlobUrl(url) {
    // URL returned by backend is /api/attachments/file/...; strip leading /api since axios baseURL is /api
    const relative = url.startsWith('/api/') ? url.slice(4) : url;
    const res = await api.get(relative, { responseType: 'blob' });
    return URL.createObjectURL(res.data);
  },

  async remove(entityType, entityId, filename) {
    const { data } = await api.delete(`/attachments/${entityType}/${entityId}/${filename}`);
    return data;
  },
};
