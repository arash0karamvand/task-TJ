import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { invalidateWorkspace } from '@/shared/api/invalidate';
import { queryKeys } from '@/shared/api/queryKeys';
import { rolesApi } from './api';

export function useRoles(options = {}) {
  return useQuery({
    queryKey: queryKeys.roles,
    queryFn: async () => {
      const response = await rolesApi.list();
      return response.data;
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

export function useCreateRole() {
  return useInvalidatingMutation({ mutationFn: (payload) => rolesApi.create(payload) });
}

export function useUpdateRole() {
  return useInvalidatingMutation({
    mutationFn: ({ id, payload }) => rolesApi.update(id, payload),
  });
}

export function useDeleteRole() {
  return useInvalidatingMutation({ mutationFn: (id) => rolesApi.remove(id) });
}
