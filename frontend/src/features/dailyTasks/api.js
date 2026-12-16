import { api } from '@/shared/api/client';
import { toQuery } from '@/shared/api/query';

export const dailyTasksApi = {
  list: (params = {}) => api.get(`/daily-tasks${toQuery(params)}`),
  templates: () => api.get('/daily-tasks/templates'),
  createTemplate: (payload) => api.post('/daily-tasks/templates', payload),
  updateTemplate: (id, payload) => api.patch(`/daily-tasks/templates/${id}`, payload),
  deleteTemplate: (id) => api.delete(`/daily-tasks/templates/${id}`),
  completeOccurrence: (id, payload) => api.post(`/daily-tasks/occurrences/${id}/complete`, payload),
};
