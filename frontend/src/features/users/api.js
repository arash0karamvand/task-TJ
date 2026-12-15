import { api } from '@/shared/api/client';

export const usersApi = {
  list: () => api.get('/users'),
  options: () => api.get('/users/options'),
  get: (id) => api.get(`/users/${id}`),
  create: (payload) => api.post('/users', payload),
  update: (id, payload) => api.patch(`/users/${id}`, payload),
  toggleActive: (id) => api.patch(`/users/${id}/toggle-active`),
  toggleDirectReport: (id, payload) => api.patch(`/users/${id}/direct-report`, payload),
  offboarded: () => api.get('/users/offboarded'),
  offboard: (id, payload) => api.post(`/users/${id}/offboard`, payload),
  archive: (id) => api.get(`/users/${id}/archive`),
};

export const departmentsApi = {
  list: () => api.get('/departments'),
  create: (payload) => api.post('/departments', payload),
  update: (id, payload) => api.patch(`/departments/${id}`, payload),
  remove: (id) => api.delete(`/departments/${id}`),
};
