import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from './http';
import { qk } from './keys';
import type { SiteStock, StockItem, StockType, SurplusInput } from './types';

export const stocksApi = {
  bySite: (siteId: number) => http.get<SiteStock>(`/api/stocks/site/${siteId}`),
  surplus: (type?: StockType, bloodGroup?: string) => http.get<StockItem[]>('/api/stocks/surplus', { type, bloodGroup }),
  declareSurplus: (body: SurplusInput) => http.post<StockItem>('/api/stocks/surplus', body),
  consume: (itemId: string, quantity: number) =>
    http.patch<StockItem>(`/api/stocks/items/${encodeURIComponent(itemId)}/consume`, { quantity }),
};

export const useSiteStock = (siteId: number | undefined) =>
  useQuery({ queryKey: qk.siteStock(siteId ?? 0), queryFn: () => stocksApi.bySite(siteId!), enabled: siteId != null });

export const useSurplus = (type?: StockType, bloodGroup?: string) =>
  useQuery({ queryKey: qk.surplus(type, bloodGroup), queryFn: () => stocksApi.surplus(type, bloodGroup) });

export function useDeclareSurplus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: stocksApi.declareSurplus,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['stocks'] }),
  });
}

export function useConsumeStock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, quantity }: { itemId: string; quantity: number }) => stocksApi.consume(itemId, quantity),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['stocks'] }),
  });
}
