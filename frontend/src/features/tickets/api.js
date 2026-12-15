import { api } from '@/shared/api/client';

export const ticketsApi = {
  list: () => api.get('/tickets'),
  get: (id) => api.get(`/tickets/${id}`),
  create: (payload) => api.post('/tickets', payload),
  reply: (id, body) => api.post(`/tickets/${id}/reply`, { body }),
  close: (id) => api.patch(`/tickets/${id}/close`),
};
