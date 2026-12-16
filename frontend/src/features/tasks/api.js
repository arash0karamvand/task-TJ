import { api } from '@/shared/api/client';
import { toQuery } from '@/shared/api/query';

export const tasksApi = {
  list: (params = {}) => api.get(`/tasks${toQuery(params)}`),
  grouped: (params = {}) => api.get(`/tasks/grouped${toQuery(params)}`),
  calendar: (params = {}) => api.get(`/tasks/calendar${toQuery(params)}`),
  delegated: () => api.get('/tasks/delegated'),
  trash: () => api.get('/tasks/trash'),
  assignableUsers: () => api.get('/tasks/assignable-users'),
  get: (id) => api.get(`/tasks/${id}`),
  create: (payload) => api.post('/tasks', payload),
  update: (id, payload) => api.patch(`/tasks/${id}`, payload),
  updateStatus: (id, status) => api.patch(`/tasks/${id}/status`, { status }),
  remove: (id) => api.delete(`/tasks/${id}`),
  restore: (id) => api.post(`/tasks/${id}/restore`),
  forceDelete: (id) => api.delete(`/tasks/${id}/force`),
  delegate: (id, payload) => api.post(`/tasks/${id}/delegate`, payload),
  share: (id, payload) => api.post(`/tasks/${id}/share`, payload),
  unshare: (id, userId) => api.delete(`/tasks/${id}/share/${userId}`),

  comments: (id) => api.get(`/tasks/${id}/comments`),
  addComment: (id, body) => api.post(`/tasks/${id}/comments`, { body }),
  deleteComment: (commentId) => api.delete(`/comments/${commentId}`),

  attachments: (id) => api.get(`/tasks/${id}/attachments`),
  uploadAttachment: (id, file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.upload(`/tasks/${id}/attachments`, formData);
  },
  deleteAttachment: (attachmentId) => api.delete(`/attachments/${attachmentId}`),
  downloadAttachment: (attachmentId) => api.download(`/attachments/${attachmentId}/download`),
};
