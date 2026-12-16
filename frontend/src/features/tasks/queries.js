import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/shared/api/queryKeys';
import { invalidateWorkspace } from '@/shared/api/invalidate';
import { tasksApi } from './api';

export function useTasks(filters = {}, options = {}) {
  return useQuery({
    queryKey: queryKeys.tasks(filters),
    queryFn: async () => {
      const response = await tasksApi.list({ per_page: 200, ...filters });
      return response.data;
    },
    ...options,
  });
}

export function useTask(id) {
  return useQuery({
    queryKey: queryKeys.task(id),
    enabled: Boolean(id),
    queryFn: async () => {
      const response = await tasksApi.get(id);
      return response.data;
    },
  });
}

export function useDelegatedTasks(enabled = true) {
  return useQuery({
    queryKey: ['tasks', 'delegated'],
    enabled,
    queryFn: async () => {
      const response = await tasksApi.delegated();
      return response.data;
    },
  });
}

export function useTrashTasks(enabled = true) {
  return useQuery({
    queryKey: ['tasks', 'trash'],
    enabled,
    queryFn: async () => {
      const response = await tasksApi.trash();
      return response.data;
    },
  });
}

export function useTaskComments(id, enabled = true) {
  return useQuery({
    queryKey: queryKeys.comments(id),
    enabled: Boolean(id) && enabled,
    queryFn: async () => {
      const response = await tasksApi.comments(id);
      return response.data;
    },
  });
}

export function useTaskAttachments(id, enabled = true) {
  return useQuery({
    queryKey: [...queryKeys.task(id), 'attachments'],
    enabled: Boolean(id) && enabled,
    queryFn: async () => {
      const response = await tasksApi.attachments(id);
      return response.data;
    },
  });
}

export function useCalendarTasks(params = {}) {
  return useQuery({
    queryKey: queryKeys.calendar(params),
    enabled: Boolean(params.from && params.to),
    queryFn: async () => {
      const response = await tasksApi.calendar(params);
      return response.data;
    },
  });
}

function useInvalidatingMutation(options) {
  const queryClient = useQueryClient();
  return useMutation({
    ...options,
    onSuccess: (...args) => {
      invalidateWorkspace(queryClient);
      return options.onSuccess?.(...args);
    },
  });
}

export function useAssignableUsers(options = {}) {
  return useQuery({
    queryKey: ['tasks', 'assignable-users'],
    queryFn: async () => {
      const response = await tasksApi.assignableUsers();
      return response.data;
    },
    ...options,
  });
}

export function useCreateTask() {
  return useInvalidatingMutation({
    mutationFn: (payload) => tasksApi.create(payload),
  });
}

export function useUpdateTask() {
  return useInvalidatingMutation({
    mutationFn: ({ id, payload }) => tasksApi.update(id, payload),
  });
}

export function useUpdateTaskStatus() {
  return useInvalidatingMutation({
    mutationFn: ({ id, status }) => tasksApi.updateStatus(id, status),
  });
}

export function useDeleteTask() {
  return useInvalidatingMutation({
    mutationFn: (id) => tasksApi.remove(id),
  });
}

export function useRestoreTask() {
  return useInvalidatingMutation({
    mutationFn: (id) => tasksApi.restore(id),
  });
}

export function useForceDeleteTask() {
  return useInvalidatingMutation({
    mutationFn: (id) => tasksApi.forceDelete(id),
  });
}

export function useDelegateTask() {
  return useInvalidatingMutation({
    mutationFn: ({ id, payload }) => tasksApi.delegate(id, payload),
  });
}

export function useShareTask() {
  return useInvalidatingMutation({
    mutationFn: ({ id, payload }) => tasksApi.share(id, payload),
  });
}

export function useUnshareTask() {
  return useInvalidatingMutation({
    mutationFn: ({ id, userId }) => tasksApi.unshare(id, userId),
  });
}

export function useAddComment() {
  return useInvalidatingMutation({
    mutationFn: ({ taskId, body }) => tasksApi.addComment(taskId, body),
  });
}

export function useDeleteComment() {
  return useInvalidatingMutation({
    mutationFn: (commentId) => tasksApi.deleteComment(commentId),
  });
}

export function useUploadAttachment() {
  return useInvalidatingMutation({
    mutationFn: ({ taskId, file }) => tasksApi.uploadAttachment(taskId, file),
  });
}

export function useDeleteAttachment() {
  return useInvalidatingMutation({
    mutationFn: (attachmentId) => tasksApi.deleteAttachment(attachmentId),
  });
}
