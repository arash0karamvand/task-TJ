import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { invalidateWorkspace } from '@/shared/api/invalidate';
import { queryKeys } from '@/shared/api/queryKeys';
import { departmentsApi, usersApi } from './api';

export function useUsers(options = {}) {
  return useQuery({
    queryKey: queryKeys.users,
    queryFn: async () => {
      const response = await usersApi.list();
      return response.data;
    },
    ...options,
  });
}

export function useUserOptions(options = {}) {
  return useQuery({
    queryKey: queryKeys.userOptions,
    queryFn: async () => {
      const response = await usersApi.options();
      return response.data;
    },
    ...options,
  });
}

export function useOffboardedUsers(options = {}) {
  return useQuery({
    queryKey: queryKeys.offboardedUsers,
    queryFn: async () => {
      const response = await usersApi.offboarded();
      return response.data;
    },
    ...options,
  });
}

export function useUserArchive(id, options = {}) {
  return useQuery({
    queryKey: queryKeys.userArchive(id),
    enabled: Boolean(id),
    queryFn: async () => {
      const response = await usersApi.archive(id);
      return response.data;
    },
    ...options,
  });
}

export function useUserDetail(id) {
  return useQuery({
    queryKey: queryKeys.user(id),
    enabled: Boolean(id),
    queryFn: async () => {
      const response = await usersApi.get(id);
      return response.data;
    },
  });
}

export function useDepartments() {
  return useQuery({
    queryKey: queryKeys.departments,
    queryFn: async () => {
      const response = await departmentsApi.list();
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

export function useCreateUser() {
  return useInvalidatingMutation({ mutationFn: (payload) => usersApi.create(payload) });
}

export function useUpdateUser() {
  return useInvalidatingMutation({
    mutationFn: ({ id, payload }) => usersApi.update(id, payload),
  });
}

export function useToggleUserActive() {
  return useInvalidatingMutation({ mutationFn: (id) => usersApi.toggleActive(id) });
}

export function useToggleDirectReport() {
  return useInvalidatingMutation({
    mutationFn: ({ id, payload }) => usersApi.toggleDirectReport(id, payload),
  });
}

export function useOffboardUser() {
  return useInvalidatingMutation({
    mutationFn: ({ id, payload }) => usersApi.offboard(id, payload),
  });
}

export function useCreateDepartment() {
  return useInvalidatingMutation({ mutationFn: (payload) => departmentsApi.create(payload) });
}

export function useUpdateDepartment() {
  return useInvalidatingMutation({
    mutationFn: ({ id, payload }) => departmentsApi.update(id, payload),
  });
}

export function useDeleteDepartment() {
  return useInvalidatingMutation({ mutationFn: (id) => departmentsApi.remove(id) });
}
