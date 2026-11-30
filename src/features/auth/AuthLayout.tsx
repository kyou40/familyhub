import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-screen flex-col items-center bg-background px-4 py-8">
      <header className="mb-6 flex items-center gap-3">
        <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="h-10 w-10" />
        <span className="text-2xl font-semibold">{t('app.name')}</span>
      </header>
      <main className="w-full max-w-md rounded-lg bg-surface p-6 shadow-sm">
        <h1 className="mb-4 text-2xl font-semibold">{title}</h1>
        {children}
      </main>
    </div>
  );
}

export function PasswordInput({
  id,
  show,
  onToggle,
}: {
  id: string;
  show: boolean;
  onToggle: () => void;
}) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      className="self-start text-sm underline underline-offset-4"
      aria-controls={id}
      aria-pressed={show}
      onClick={onToggle}
    >
      {show ? t('common.hidePassword') : t('common.showPassword')}
    </button>
  );
}
