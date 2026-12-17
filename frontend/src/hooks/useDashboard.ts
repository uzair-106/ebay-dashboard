'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AccountsFilterParams, api, CreateTestAccountPayload } from '@/lib/api';

export const queryKeys = {
  health: ['health'] as const,
  systemStatus: ['system', 'status'] as const,
  overview: ['dashboard', 'overview'] as const,
  accounts: (filters?: AccountsFilterParams) => ['accounts', filters ?? {}] as const,
  accountDetail: (id: string) => ['accounts', id] as const,
  accountProducts: (id: string) => ['accounts', id, 'products'] as const,
};

export function useHealth() {
  return useQuery({
    queryKey: queryKeys.health,
    queryFn: api.getHealth,
    refetchInterval: 30_000,
    retry: 1,
  });
}

export function useSystemStatus() {
  return useQuery({
    queryKey: queryKeys.systemStatus,
    queryFn: api.getSystemStatus,
    refetchInterval: 30_000,
    retry: 1,
  });
}

export function useOverview() {
  return useQuery({
    queryKey: queryKeys.overview,
    queryFn: api.getOverview,
  });
}

export const useDashboardOverview = useOverview;

export function useAccounts(filters?: AccountsFilterParams) {
  return useQuery({
    queryKey: queryKeys.accounts(filters),
    queryFn: () => api.getAccounts(filters),
  });
}

export function useAccountDetail(id: string) {
  return useQuery({
    queryKey: queryKeys.accountDetail(id),
    queryFn: () => api.getAccountDetail(id),
    enabled: Boolean(id),
  });
}

export function useAccountProducts(id: string) {
  return useQuery({
    queryKey: queryKeys.accountProducts(id),
    queryFn: () => api.getAccountProducts(id),
    enabled: Boolean(id),
  });
}

export function useSyncAccount() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (accountId: string) => api.syncAccount(accountId),
    onSuccess: (_data, accountId) => {
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.overview });
      queryClient.invalidateQueries({ queryKey: queryKeys.accountDetail(accountId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.accountProducts(accountId) });
    },
  });
}

export function useDisconnectAccount() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (accountId: string) => api.disconnectAccount(accountId),
    onSuccess: (_data, accountId) => {
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.overview });
      queryClient.invalidateQueries({ queryKey: queryKeys.accountDetail(accountId) });
    },
  });
}

export function useCreateTestAccount() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateTestAccountPayload) => api.createTestAccount(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.overview });
    },
  });
}

export function useRunDueSyncs() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => api.runDueSyncs(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.overview });
      queryClient.invalidateQueries({ queryKey: queryKeys.systemStatus });
    },
  });
}

export function useStartEbayOAuth() {
  return useMutation({
    mutationFn: (accountId?: string) => api.getEbayAuthUrl(accountId),
    onSuccess: ({ authUrl }) => {
      window.location.href = authUrl;
    },
  });
}
