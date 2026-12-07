import { useState } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import '@/i18n';
import { createQueryClient } from '@/lib/queryClient';
import { SessionProvider } from '@/features/auth/SessionContext';
import { AuthGate } from '@/features/auth/AuthGate';
import { AppRoutes } from '@/router';
import { ToastProvider } from '@/components/feedback/Toaster';
import { useAuth } from '@/features/auth/SessionContext';
import { useLiveSignals } from '@/lib/signals';
import { PushBridge } from '@/features/notifications/PushBridge';
import { AppErrorBoundary } from '@/components/feedback/AppErrorBoundary';

/** Subscribes to the family and user signal channels once per session (Task 8). */
function LiveSignals() {
  const { me } = useAuth();
  useLiveSignals(me?.familyId ?? null, me?.id ?? null);
  return null;
}

/** The router basename: the Pages sub-path in production, '/' when served at the root. */
function basename(): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return base && window.location.pathname.startsWith(base) ? base : '/';
}

export default function App() {
  const [queryClient] = useState(createQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter basename={basename()}>
        <SessionProvider>
          <ToastProvider>
            <LiveSignals />
            <PushBridge />
            <AppErrorBoundary>
              <AuthGate>
                <AppRoutes />
              </AuthGate>
            </AppErrorBoundary>
          </ToastProvider>
        </SessionProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
