import { useTranslation } from 'react-i18next';

// Temporary page body until each feature task replaces its route.
export function PlaceholderPage({ titleKey }: { titleKey: string }) {
  const { t } = useTranslation();
  return (
    <div className="p-4 sm:p-6">
      <h1 className="text-2xl font-semibold">{t(titleKey)}</h1>
    </div>
  );
}
