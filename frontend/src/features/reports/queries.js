import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/shared/api/queryKeys';
import { invalidateWorkspace } from '@/shared/api/invalidate';
import { reportsApi } from './api';

export function useReports(box = 'mine', options = {}) {
  return useQuery({
    queryKey: queryKeys.reports(box),
    queryFn: async () => {
      const response = await reportsApi.list(box);
      return response.data;
    },
    ...options,
  });
}

export function useReport(id) {
  return useQuery({
    queryKey: queryKeys.report(id),
    enabled: Boolean(id),
    queryFn: async () => {
      const response = await reportsApi.get(id);
      return response.data;
    },
  });
}

export function useReportSummaries(options = {}) {
  return useQuery({
    queryKey: queryKeys.reportSummaries,
    queryFn: async () => {
      const response = await reportsApi.summaries();
      return response.data;
    },
    ...options,
  });
}

export function useReportSummary(id) {
  return useQuery({
    queryKey: queryKeys.reportSummary(id),
    enabled: Boolean(id),
    queryFn: async () => {
      const response = await reportsApi.summary(id);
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

export function useCreateReport() {
  return useInvalidatingMutation({ mutationFn: (payload) => reportsApi.create(payload) });
}

export function useCreateReportSummary() {
  return useInvalidatingMutation({ mutationFn: (payload) => reportsApi.createSummary(payload) });
}
