import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/shared/api/queryKeys';
import { invalidateWorkspace } from '@/shared/api/invalidate';
import { ticketsApi } from './api';

export function useTickets(filters = {}, options = {}) {
  return useQuery({
    queryKey: queryKeys.tickets(filters),
    queryFn: async () => {
      const response = await ticketsApi.list(filters);
      return response.data;
    },
    ...options,
  });
}

export function useTicketTargets(options = {}) {
  return useQuery({
    queryKey: queryKeys.ticketTargets,
    queryFn: async () => {
      const response = await ticketsApi.targets();
      return response.data;
    },
    ...options,
  });
}

export function useTicketDomains(options = {}) {
  return useQuery({
    queryKey: queryKeys.ticketDomains,
    queryFn: async () => {
      const response = await ticketsApi.domains();
      return response;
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
    mutationFn: ({ id, body, files = [] }) => ticketsApi.reply(id, body, files),
  });
}

export function usePassTicket() {
  return useInvalidatingMutation({
    mutationFn: ({ id, payload }) => ticketsApi.pass(id, payload),
  });
}

export function useUpdateTicketStatus() {
  return useInvalidatingMutation({
    mutationFn: ({ id, status }) => ticketsApi.updateStatus(id, status),
  });
}

export function useCloseTicket() {
  return useInvalidatingMutation({ mutationFn: (id) => ticketsApi.close(id) });
}

export function useUploadTicketAttachment() {
  return useInvalidatingMutation({
    mutationFn: ({ id, file }) => ticketsApi.uploadAttachment(id, file),
  });
}

export function useDeleteTicketAttachment() {
  return useInvalidatingMutation({
    mutationFn: (attachmentId) => ticketsApi.deleteAttachment(attachmentId),
  });
}

export function useCreateTicketDomain() {
  return useInvalidatingMutation({
    mutationFn: (payload) => ticketsApi.createDomain(payload),
  });
}

export function useUpdateTicketDomain() {
  return useInvalidatingMutation({
    mutationFn: ({ id, payload }) => ticketsApi.updateDomain(id, payload),
  });
}

export function useDeleteTicketDomain() {
  return useInvalidatingMutation({
    mutationFn: (id) => ticketsApi.deleteDomain(id),
  });
}
