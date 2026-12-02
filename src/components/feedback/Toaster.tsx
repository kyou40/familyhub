import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';
import { cn } from '@/lib/utils';

type Toast = {
  id: number;
  kind: 'notice' | 'error';
  message: string;
};

/**
 * DEC-25: actions are not confirmed with pop-ups; the change itself shows on screen.
 * Only problems (error) and alerts that arrive on their own (notice, e.g. a push
 * while the app is open) appear here.
 */
export type ToastApi = {
  error: (message: string) => void;
  notice: (message: string) => void;
};

const ToastContext = createContext<ToastApi | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(1);

  const dismiss = useCallback(
    (id: number) => setToasts((all) => all.filter((x) => x.id !== id)),
    [],
  );

  const push = useCallback(
    (toast: Omit<Toast, 'id'>) => {
      const id = next.current++;
      setToasts((all) => [...all.slice(-2), { ...toast, id }]);
      window.setTimeout(() => dismiss(id), 4000);
    },
    [dismiss],
  );

  const api = useMemo<ToastApi>(
    () => ({
      error: (message) => push({ kind: 'error', message }),
      notice: (message) => push({ kind: 'notice', message }),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 sm:bottom-6"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={cn(
              'pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-lg border-2 bg-surface px-4 py-3 shadow-lg',
              toast.kind === 'error' ? 'border-danger' : 'border-success',
            )}
          >
            {toast.kind === 'error' ? (
              <AlertCircle className="h-5 w-5 shrink-0 text-danger" aria-hidden />
            ) : (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-success" aria-hidden />
            )}
            <span className="flex-1">{toast.message}</span>
            <button
              type="button"
              className="flex min-h-touch min-w-touch items-center justify-center"
              aria-label={t('toast.dismiss')}
              onClick={() => dismiss(toast.id)}
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

const noop: ToastApi = { error: () => {}, notice: () => {} };

export function useToast(): ToastApi {
  return useContext(ToastContext) ?? noop;
}
