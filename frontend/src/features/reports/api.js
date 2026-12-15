import { api } from '@/shared/api/client';
import { toQuery } from '@/shared/api/query';

export const reportsApi = {
  list: (box = 'mine') => api.get(`/reports${toQuery({ box })}`),
  get: (id) => api.get(`/reports/${id}`),
  create: (payload) => api.post('/reports', payload),
  summaries: () => api.get('/reports/summaries'),
  summary: (id) => api.get(`/reports/summaries/${id}`),
  createSummary: (payload) => api.post('/reports/summaries', payload),
};
