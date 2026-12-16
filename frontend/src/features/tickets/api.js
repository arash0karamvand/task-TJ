import { api } from '@/shared/api/client';
import { toQuery } from '@/shared/api/query';

export const ticketsApi = {
  list: (params = {}) => api.get(`/tickets${toQuery(params)}`),
  targets: () => api.get('/tickets/targets'),
  get: (id) => api.get(`/tickets/${id}`),
  create: (payload) => api.post('/tickets', payload),
  reply: (id, body, files = []) => {
    if (files.length > 0) {
      const formData = new FormData();
      formData.append('body', body);
      files.forEach((file) => formData.append('attachments[]', file));
      return api.upload(`/tickets/${id}/reply`, formData);
    }
    return api.post(`/tickets/${id}/reply`, { body });
  },
  pass: (id, payload) => api.post(`/tickets/${id}/pass`, payload),
  updateStatus: (id, status) => api.patch(`/tickets/${id}/status`, { status }),
  close: (id) => api.patch(`/tickets/${id}/close`),
  uploadAttachment: (id, file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.upload(`/tickets/${id}/attachments`, formData);
  },
  deleteAttachment: (attachmentId) => api.delete(`/ticket-attachments/${attachmentId}`),
  downloadAttachment: (attachmentId) => api.download(`/ticket-attachments/${attachmentId}/download`),

  domains: () => api.get('/ticket-domains'),
  createDomain: (payload) => api.post('/ticket-domains', payload),
  updateDomain: (id, payload) => api.patch(`/ticket-domains/${id}`, payload),
  deleteDomain: (id) => api.delete(`/ticket-domains/${id}`),
};
