import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/shared/api/queryKeys';
import { invalidateWorkspace } from '@/shared/api/invalidate';
import { ticketsApi } from './api';

export function useTickets(options = {}) {
  return useQuery({
    queryKey: queryKeys.tickets,
    queryFn: async () => {
      const response = await ticketsApi.list();
      return response.data;
    },
    ...options,
  });
}

export function useTicket(id) {
  return useQuery({
    queryKey: queryKeys.ticket(id),
    enabled: Boolean(id),
    queryFn: async () => {
      const response = await ticketsApi.get(id);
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

export function useCreateTicket() {
  return useInvalidatingMutation({ mutationFn: (payload) => ticketsApi.create(payload) });
}

export function useReplyTicket() {
  return useInvalidatingMutation({
    mutationFn: ({ id, body }) => ticketsApi.reply(id, body),
  });
}

export function useCloseTicket() {
  return useInvalidatingMutation({ mutationFn: (id) => ticketsApi.close(id) });
}
