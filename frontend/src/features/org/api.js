import { api } from '@/shared/api/client';

export const orgApi = {
  get: () => api.get('/org'),
};
