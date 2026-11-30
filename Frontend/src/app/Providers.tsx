import { useState, type ReactNode } from 'react';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import { createQueryClient } from '@/api/queryClient';
import { ThemeProvider, ToastViewport } from '@/ui';

/** Theme, motion preferences, React Query and the toast viewport. Auth is added by the caller. */
export function Providers({ children, client }: { children: ReactNode; client?: QueryClient }) {
  const [qc] = useState(() => client ?? createQueryClient());
  return (
    <ThemeProvider>
      <MotionConfig reducedMotion="user">
        <QueryClientProvider client={qc}>
          {children}
          <ToastViewport />
        </QueryClientProvider>
      </MotionConfig>
    </ThemeProvider>
  );
}
