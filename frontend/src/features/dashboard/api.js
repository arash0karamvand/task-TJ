import { api } from '@/shared/api/client';

export const dashboardApi = {
  get: () => api.get('/dashboard'),
};
