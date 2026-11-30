import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { isApiError } from './http';
import { toast } from '@/ui/toast-store';

declare module '@tanstack/react-query' {
  interface Register {
    /** `meta.silent: true` stops the automatic error toast (the screen handles the error itself). */
    queryMeta: { silent?: boolean };
    mutationMeta: { silent?: boolean };
  }
}

export const errorText = (e: unknown) => (isApiError(e) ? e.userMessage : 'Something went wrong. Try again.');

/** One client per app. ProblemDetail errors become toasts unless `meta.silent`. */
export function createQueryClient() {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        if (query.meta?.silent) return;
        if (isApiError(error) && error.status === 404) return; // shown inline as a missing state
        toast.error(errorText(error));
      },
    }),
    mutationCache: new MutationCache({
      onError: (error, _vars, _ctx, mutation) => {
        if (mutation.meta?.silent) return;
        toast.error(errorText(error));
      },
    }),
    defaultOptions: {
      queries: {
        retry: (count, error) => (isApiError(error) && error.status >= 400 && error.status < 500 ? false : count < 1),
        refetchOnWindowFocus: false,
        staleTime: 20_000,
      },
      mutations: { retry: false },
    },
  });
}
