import type { ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useReturnFocus } from '@/components/ui/useReturnFocus';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/**
 * Forms open as a full-height sheet on phones, a centred modal on tablets and
 * a side panel on desktop (F.6). Esc or the close button closes it.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const returnFocus = useReturnFocus(open);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <Dialog.Content
          onCloseAutoFocus={returnFocus}
          aria-describedby={undefined}
          className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-surface sm:inset-auto sm:left-1/2 sm:top-1/2 sm:max-h-[90vh] sm:w-[36rem] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-lg sm:shadow-lg lg:inset-y-0 lg:left-auto lg:right-0 lg:top-0 lg:max-h-none lg:w-[32rem] lg:translate-x-0 lg:translate-y-0 lg:rounded-none"
        >
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-surface px-4 py-2">
            <Dialog.Title className="text-xl font-semibold">{title}</Dialog.Title>
            <Dialog.Close
              className="flex min-h-touch min-w-touch items-center justify-center rounded-full hover:bg-black/5"
              aria-label={t('common.close')}
            >
              <X className="h-5 w-5" aria-hidden />
            </Dialog.Close>
          </div>
          <div className="flex-1 p-4">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
