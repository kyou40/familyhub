import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { FolderPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/feedback/Toaster';
import { toAppError } from '@/lib/errors';
import { createFolder, useFolders } from './api';

/** Choose an album folder (or none = All photos), with a quick New folder (DEC-23). */
export function FolderPicker({
  value,
  onChange,
  id = 'folder-picker',
}: {
  value: string | null;
  onChange: (folderId: string | null) => void;
  id?: string;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const folders = useFolders();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  const add = async () => {
    if (!name.trim()) return;
    setBusy(true);
    try {
      const f = await createFolder(name.trim());
      await queryClient.invalidateQueries({ queryKey: ['album_folders'] });
      onChange(f.id);
      setAdding(false);
      setName('');
    } catch (e) {
      toast.error(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="font-medium">
        {t('album.folders.choose')}
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <select
          id={id}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value || null)}
          className="min-h-touch min-w-0 flex-1 rounded-lg border-2 border-border bg-surface px-3 text-base"
        >
          <option value="">{t('album.folders.none')}</option>
          {(folders.data ?? []).map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
        {!adding ? (
          <Button size="sm" variant="secondary" onClick={() => setAdding(true)}>
            <FolderPlus className="h-4 w-4" aria-hidden />
            {t('album.folders.new')}
          </Button>
        ) : null}
      </div>
      {adding ? (
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={`${id}-new`} className="sr-only">
            {t('album.folders.name')}
          </label>
          <input
            id={`${id}-new`}
            // eslint-disable-next-line jsx-a11y/no-autofocus -- the member just asked for a new folder
            autoFocus
            value={name}
            maxLength={60}
            placeholder={t('album.folders.namePlaceholder')}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void add();
              }
            }}
            className="min-h-touch min-w-0 flex-1 rounded-lg border-2 border-border bg-surface px-3 text-base"
          />
          <Button size="sm" loading={busy} disabled={!name.trim()} onClick={() => void add()}>
            {t('album.folders.create')}
          </Button>
          <Button size="sm" variant="text" onClick={() => setAdding(false)}>
            {t('common.cancel')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
