import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { invalidateWorkspace } from '@/shared/api/invalidate';
import { queryKeys } from '@/shared/api/queryKeys';
import { dailyTasksApi } from './api';

export function useDailyTasks(params = {}, options = {}) {
  return useQuery({
    queryKey: queryKeys.dailyTasks(params),
    queryFn: async () => {
      const response = await dailyTasksApi.list(params);
      return response;
    },
    ...options,
  });
}

export function useDailyTaskTemplates(options = {}) {
  return useQuery({
    queryKey: queryKeys.dailyTaskTemplates,
    queryFn: async () => {
      const response = await dailyTasksApi.templates();
      return response;
    },
    ...options,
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

export function useCreateDailyTemplate() {
  return useInvalidatingMutation({
    mutationFn: (payload) => dailyTasksApi.createTemplate(payload),
  });
}

export function useUpdateDailyTemplate() {
  return useInvalidatingMutation({
    mutationFn: ({ id, payload }) => dailyTasksApi.updateTemplate(id, payload),
  });
}

export function useDeleteDailyTemplate() {
  return useInvalidatingMutation({
    mutationFn: (id) => dailyTasksApi.deleteTemplate(id),
  });
}

export function useCompleteDailyOccurrence() {
  return useInvalidatingMutation({
    mutationFn: ({ id, payload }) => dailyTasksApi.completeOccurrence(id, payload),
  });
}
