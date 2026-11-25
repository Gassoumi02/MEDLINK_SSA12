import { useQuery } from '@tanstack/react-query';
import { http } from './http';
import { qk } from './keys';
import type { ServiceHealth } from './types';

export const platformApi = {
  health: () => http.get<ServiceHealth[]>('/api/platform/health'),
};

export const usePlatformHealth = () =>
  useQuery({ queryKey: qk.platformHealth, queryFn: platformApi.health, refetchInterval: 15_000 });
