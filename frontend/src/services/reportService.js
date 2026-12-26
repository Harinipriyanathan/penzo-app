import api from './api';

export const reportService = {
  async getCustomReport(params = {}) {
    const { data } = await api.get('/reports/custom', { params });
    return data;
  },

  async exportCsv(params = {}) {
    const res = await api.get('/reports/export/csv', { params, responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `paynest_report_${params.preset || 'custom'}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  },

  async exportPdf(params = {}) {
    const res = await api.get('/reports/export/pdf', { params, responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `paynest_report_${params.preset || 'custom'}.pdf`;
    a.click();
    window.URL.revokeObjectURL(url);
  },
};
