import { useTranslation } from 'react-i18next';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** States an AI draft in words with Add, Edit and Cancel (FR-061, FR-071). */
export function EventPreviewCard({
  summary,
  similar,
  busy,
  onAdd,
  onEdit,
  onCancel,
}: {
  summary: string;
  similar?: boolean;
  busy?: boolean;
  onAdd: () => void;
  onEdit: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  return (
    <section
      aria-label={t('ai.preview.label')}
      className="flex flex-col gap-3 rounded-lg border-2 border-primary/40 bg-surface p-4"
    >
      <p className="flex items-center gap-2 text-sm font-medium text-muted">
        <Sparkles className="h-4 w-4" aria-hidden />
        {t('ai.preview.heading')}
      </p>
      <p className="text-lg">{summary}</p>
      {similar ? <p className="text-sm">{t('ai.preview.similar')}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button onClick={onAdd} loading={busy}>
          {t('ai.preview.add')}
        </Button>
        <Button variant="secondary" onClick={onEdit} disabled={busy}>
          {t('ai.preview.edit')}
        </Button>
        <Button variant="text" onClick={onCancel} disabled={busy}>
          {t('common.cancel')}
        </Button>
      </div>
    </section>
  );
}
