import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Camera, Copy, Eye, EyeOff, KeyRound, Lock, Pencil, Plus, ShieldCheck, Trash2, Users, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FormAlert, TextAreaField, TextField } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select-field';
import { Sheet } from '@/components/ui/sheet';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';
import { useToast } from '@/components/feedback/Toaster';
import { useMe } from '@/features/auth/SessionContext';
import { useMembers } from '@/features/family/api';
import { toAppError } from '@/lib/errors';
import { formatDateTime } from '@/lib/time';
import { cn } from '@/lib/utils';
import { addStrings } from '@/i18n';
import strings from '@/i18n/vault.en.json';

addStrings(strings);
import {
  deleteVaultItem,
  KIND_FIELDS,
  revealVaultItem,
  saveVaultItem,
  SECRET_FIELDS,
  useVaultItems,
  VAULT_KINDS,
  type VaultField,
  type VaultFields,
  type VaultItem,
  type VaultKind,
  type VaultVisibility,
} from './api';
import {
  listVaultPhotos,
  MAX_VAULT_PHOTOS,
  removeVaultPhotos,
  uploadVaultPhoto,
  useVaultPhotoUrl,
  type VaultPhoto,
} from './photos';
import { VaultPhotos } from './VaultPhotos';
import { IMAGE_ACCEPT } from '@/lib/imageTypes';

const KIND_ICON: Record<VaultKind, string> = { ic: '🪪', passport: '🛂', bank: '🏦', login: '🔑', other: '📄' };
/** Shown details hide themselves after a minute, and when the app goes to the background. */
const SHOW_FOR_MS = 60_000;

/** The Family database (DEC-25): documents and logins, Only me or shared with the family. */
export function VaultPage() {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const queryClient = useQueryClient();
  const items = useVaultItems();
  const members = useMembers();
  const [open, setOpen] = useState<{ id: string; fields: VaultFields; photos: VaultPhoto[] } | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ item: VaultItem | null; fields: VaultFields; photos: VaultPhoto[] } | null>(null);
  const familyId = me.familyId ?? '';
  const [removing, setRemoving] = useState<VaultItem | null>(null);

  const names: Record<string, string> = {};
  for (const m of members.data ?? []) names[m.user_id] = m.display_name;
  const nameOf = (id: string | null) => (id && names[id]) || t('common.formerMember');

  // Details never stay on screen: a minute, or until the app is hidden.
  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => setOpen(null), SHOW_FOR_MS);
    const onHide = () => document.visibilityState === 'hidden' && setOpen(null);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [open]);

  const reveal = async (item: VaultItem) => {
    if (open?.id === item.id) {
      setOpen(null);
      return;
    }
    setLoading(item.id);
    try {
      // The details first: opening them is what records who looked at a shared item.
      const fields = await revealVaultItem(item.id);
      setOpen({ id: item.id, fields, photos: await listVaultPhotos(familyId, item.id) });
    } catch (e) {
      toast.error(toAppError(e).message);
    } finally {
      setLoading(null);
    }
  };

  const edit = async (item: VaultItem) => {
    setLoading(item.id);
    try {
      const fields = open?.id === item.id ? open.fields : await revealVaultItem(item.id);
      const photos = open?.id === item.id ? open.photos : await listVaultPhotos(familyId, item.id);
      setOpen(null);
      setEditing({ item, fields, photos });
    } catch (e) {
      toast.error(toAppError(e).message);
    } finally {
      setLoading(null);
    }
  };

  const remove = async () => {
    if (!removing) return;
    try {
      await removeVaultPhotos(await listVaultPhotos(familyId, removing.id));
      await deleteVaultItem(removing.id);
      if (open?.id === removing.id) setOpen(null);
      await queryClient.invalidateQueries({ queryKey: ['family_vault_items'] });
    } catch (e) {
      toast.error(toAppError(e).message);
    } finally {
      setRemoving(null);
    }
  };

  const all = items.data ?? [];
  const mine = all.filter((i) => i.owner_id === me.id);
  const shared = all.filter((i) => i.owner_id !== me.id);

  const card = (item: VaultItem) => {
    const own = item.owner_id === me.id;
    const shown = open?.id === item.id ? open.fields : null;
    return (
      <li key={item.id} className="flex flex-col gap-2 rounded-lg border-2 border-border p-3">
        <div className="flex items-start gap-3">
          <span className="text-2xl leading-none" aria-hidden>
            {KIND_ICON[item.kind]}
          </span>
          <div className="min-w-0 flex-1">
            <p className="break-words font-semibold">{item.title}</p>
            <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
              <span>{t(`vault.kinds.${item.kind}`)}</span>
              <span aria-hidden>·</span>
              {item.visibility === 'family' ? (
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3.5 w-3.5" aria-hidden />
                  {own ? t('vault.visibility.family') : t('vault.sharedBy', { name: nameOf(item.owner_id) })}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <Lock className="h-3.5 w-3.5" aria-hidden />
                  {t('vault.visibility.private')}
                </span>
              )}
            </p>
            {own && item.visibility === 'family' && item.last_opened_by && item.last_opened_at ? (
              <p className="text-xs text-muted">
                {t('vault.lastOpened', {
                  name: nameOf(item.last_opened_by),
                  when: formatDateTime(item.last_opened_at, me.timeZone),
                })}
              </p>
            ) : null}
          </div>
        </div>
        {shown && open ? (
          <>
            <Details kind={item.kind} fields={shown} hasPhotos={open.photos.length > 0} />
            <VaultPhotos photos={open.photos} title={item.title} />
          </>
        ) : null}
        <div className="flex flex-wrap gap-x-1 gap-y-2">
          <Button size="sm" variant="secondary" loading={loading === item.id} onClick={() => void reveal(item)}>
            {shown ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
            {shown ? t('vault.hide') : t('vault.show')}
          </Button>
          {own ? (
            <>
              <Button size="sm" variant="ghost" className="px-2" aria-label={t('vault.editNamed', { title: item.title })} onClick={() => void edit(item)}>
                <Pencil className="h-4 w-4" aria-hidden />
                {t('vault.edit')}
              </Button>
              <Button size="sm" variant="ghost" className="px-2" aria-label={t('vault.removeNamed', { title: item.title })} onClick={() => setRemoving(item)}>
                <Trash2 className="h-4 w-4" aria-hidden />
                {t('vault.remove')}
              </Button>
            </>
          ) : null}
        </div>
      </li>
    );
  };

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <KeyRound className="h-6 w-6" aria-hidden />
          {t('vault.title')}
        </h1>
        {!me.isDemo ? (
          <Button onClick={() => setEditing({ item: null, fields: {}, photos: [] })}>
            <Plus className="h-5 w-5" aria-hidden />
            {t('vault.add')}
          </Button>
        ) : null}
      </div>

      <section className="flex gap-3 rounded-lg border-2 border-primary/40 bg-primary-soft/40 p-4" aria-label={t('vault.aboutTitle')}>
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
        <div className="flex flex-col gap-1">
          <p>{t('vault.about1')}</p>
          <p className="text-sm text-muted">{t('vault.about2')}</p>
        </div>
      </section>
      {me.isDemo ? <FormAlert message={t('vault.demo')} /> : null}

      <section aria-labelledby="vault-mine" className="flex flex-col gap-3">
        <h2 id="vault-mine" className="text-xl font-semibold">
          {t('vault.mine')}
        </h2>
        {items.isLoading ? <p role="status">{t('common.loading')}</p> : null}
        {!items.isLoading && mine.length === 0 ? <p className="text-muted">{t('vault.emptyMine')}</p> : null}
        <ul className="flex flex-col gap-2">{mine.map(card)}</ul>
      </section>

      {shared.length > 0 ? (
        <section aria-labelledby="vault-shared" className="flex flex-col gap-3">
          <h2 id="vault-shared" className="text-xl font-semibold">
            {t('vault.shared')}
          </h2>
          <ul className="flex flex-col gap-2">{shared.map(card)}</ul>
        </section>
      ) : null}

      <Sheet
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title={editing?.item ? t('vault.editTitle') : t('vault.newTitle')}
      >
        {editing ? (
          <VaultForm
            item={editing.item}
            initial={editing.fields}
            initialPhotos={editing.photos}
            familyId={familyId}
            onSaved={() => {
              setEditing(null);
              void queryClient.invalidateQueries({ queryKey: ['family_vault_items'] });
              void queryClient.invalidateQueries({ queryKey: ['vault_photos'] });
            }}
          />
        ) : null}
      </Sheet>

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={t('vault.removeTitle')}
        body={t('vault.removeBody', { title: removing?.title ?? '' })}
        confirmLabel={t('vault.remove')}
        onConfirm={() => void remove()}
      />
    </div>
  );
}

/** The opened details: secret ones as dots until shown; each can be copied. */
function Details({ kind, fields, hasPhotos }: { kind: VaultKind; fields: VaultFields; hasPhotos: boolean }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [visible, setVisible] = useState<Set<VaultField>>(new Set());
  const rows = KIND_FIELDS[kind].filter((f) => fields[f]);
  if (rows.length === 0) return hasPhotos ? null : <p className="text-sm text-muted">{t('vault.noDetails')}</p>;
  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      toast.error(t('chat.actions.copyFailed'));
    }
  };
  return (
    <dl className="flex flex-col gap-2 rounded-md bg-black/[0.03] p-3">
      {rows.map((f) => {
        const value = fields[f]!;
        const secret = SECRET_FIELDS.has(f) && !visible.has(f);
        const label = t(`vault.fields.${kind}.${f}`, { defaultValue: t(`vault.fields.${f}`) });
        return (
          <div key={f} className="flex flex-col gap-0.5">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="flex items-start gap-2">
              <span className={cn('min-w-0 flex-1 break-words', f === 'notes' ? 'whitespace-pre-wrap' : 'font-mono')}>
                {secret ? '••••••••' : value}
              </span>
              {SECRET_FIELDS.has(f) ? (
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={visible.has(f) ? t('vault.hideField', { label }) : t('vault.showField', { label })}
                  onClick={() =>
                    setVisible((v) => {
                      const next = new Set(v);
                      if (next.has(f)) next.delete(f);
                      else next.add(f);
                      return next;
                    })
                  }
                >
                  {visible.has(f) ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
                </Button>
              ) : null}
              {f !== 'notes' ? (
                <Button size="icon" variant="ghost" aria-label={t('vault.copyField', { label })} onClick={() => void copy(value)}>
                  <Copy className="h-4 w-4" aria-hidden />
                </Button>
              ) : null}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function VaultForm({
  item,
  initial,
  initialPhotos,
  familyId,
  onSaved,
}: {
  item: VaultItem | null;
  initial: VaultFields;
  initialPhotos: VaultPhoto[];
  familyId: string;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const [kind, setKind] = useState<VaultKind>(item?.kind ?? 'login');
  const [title, setTitle] = useState(item?.title ?? '');
  const [visibility, setVisibility] = useState<VaultVisibility>(item?.visibility ?? 'private');
  const [fields, setFields] = useState<VaultFields>(initial);
  const [showSecret, setShowSecret] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [titleError, setTitleError] = useState<string | undefined>();
  // Photos (DEC-26): kept ones, ones to remove on save, and new files to upload on save.
  const [kept, setKept] = useState<VaultPhoto[]>(initialPhotos);
  const [dropped, setDropped] = useState<VaultPhoto[]>([]);
  const [added, setAdded] = useState<{ file: File; url: string }[]>([]);
  const room = MAX_VAULT_PHOTOS - kept.length - added.length;
  const addedRef = useRef(added);
  addedRef.current = added;
  useEffect(() => () => addedRef.current.forEach((a) => URL.revokeObjectURL(a.url)), []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || title.trim().length > 80) {
      setTitleError(t('vault.titleError'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const id = await saveVaultItem({ id: item?.id ?? null, kind, title, visibility, fields });
      await removeVaultPhotos(dropped);
      for (const a of added) await uploadVaultPhoto(familyId, id, a.file);
      onSaved();
    } catch (err) {
      setError(toAppError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const field = (f: VaultField) => {
    const label = t(`vault.fields.${kind}.${f}`, { defaultValue: t(`vault.fields.${f}`) });
    const common = {
      label,
      value: fields[f] ?? '',
      autoComplete: 'off',
      spellCheck: false,
    };
    if (f === 'notes') {
      return (
        <TextAreaField
          key={f}
          {...common}
          maxLength={2000}
          onChange={(e) => setFields((v) => ({ ...v, notes: e.target.value }))}
        />
      );
    }
    return (
      <TextField
        key={f}
        {...common}
        type={f === 'expiry' ? 'date' : SECRET_FIELDS.has(f) && !showSecret ? 'password' : 'text'}
        maxLength={300}
        autoComplete={f === 'password' ? 'new-password' : 'off'}
        onChange={(e) => setFields((v) => ({ ...v, [f]: e.target.value }))}
      />
    );
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => void submit(e)} noValidate>
      {error ? <FormAlert message={error} /> : null}
      <SelectField
        label={t('vault.kind')}
        value={kind}
        onChange={(e) => setKind(e.target.value as VaultKind)}
        options={VAULT_KINDS.map((k) => ({ value: k, label: `${KIND_ICON[k]} ${t(`vault.kinds.${k}`)}` }))}
      />
      <TextField
        label={t('vault.itemTitle')}
        hint={t('vault.itemTitleHint')}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        maxLength={80}
        required
        error={titleError}
      />
      {KIND_FIELDS[kind].map(field)}
      {KIND_FIELDS[kind].some((f) => SECRET_FIELDS.has(f)) ? (
        <label className="flex min-h-touch items-center gap-2">
          <input type="checkbox" checked={showSecret} onChange={(e) => setShowSecret(e.target.checked)} />
          {t('vault.showWhileTyping')}
        </label>
      ) : null}
      <fieldset className="flex flex-col gap-2">
        <legend className="font-medium">{t('vault.photos.title')}</legend>
        <p className="text-sm text-muted">{t('vault.photos.hint', { count: MAX_VAULT_PHOTOS })}</p>
        <ul className="flex flex-wrap gap-2">
          {kept.map((p, i) => (
            <li key={p.id} className="relative">
              <ExistingThumb photo={p} />
              <button
                type="button"
                onClick={() => {
                  setKept((k) => k.filter((x) => x.id !== p.id));
                  setDropped((d) => [...d, p]);
                }}
                aria-label={t('vault.photos.remove', { n: i + 1 })}
                className="absolute right-0.5 top-0.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </li>
          ))}
          {added.map((a, i) => (
            <li key={a.url} className="relative h-20 w-20 overflow-hidden rounded-lg bg-black/5">
              <img src={a.url} alt={t('vault.photos.new', { n: i + 1 })} className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(a.url);
                  setAdded((x) => x.filter((y) => y.url !== a.url));
                }}
                aria-label={t('vault.photos.removeNew', { n: i + 1 })}
                className="absolute right-0.5 top-0.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        {room > 0 ? (
          <label className="flex min-h-touch cursor-pointer items-center gap-2 self-start rounded-md border-2 border-border px-3 font-medium focus-within:ring-1 focus-within:ring-primary">
            <Camera className="h-5 w-5" aria-hidden />
            {t('vault.photos.add')}
            <input
              type="file"
              accept={IMAGE_ACCEPT}
              multiple
              className="sr-only"
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []).filter((f) => f.type.startsWith('image/') || f.type === '');
                setAdded((x) => [...x, ...files.slice(0, room).map((file) => ({ file, url: URL.createObjectURL(file) }))]);
                e.target.value = '';
              }}
            />
          </label>
        ) : null}
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="font-medium">{t('vault.whoCanSee')}</legend>
        {(['private', 'family'] as const).map((v) => (
          <div key={v} className="flex flex-col">
            <label className="flex min-h-touch items-center gap-2 font-medium">
              <input
                type="radio"
                name="vault-visibility"
                checked={visibility === v}
                aria-describedby={`vault-vis-${v}`}
                onChange={() => setVisibility(v)}
              />
              {t(`vault.visibility.${v}`)}
            </label>
            <p id={`vault-vis-${v}`} className="pl-6 text-sm text-muted">
              {t(`vault.visibilityHint.${v}`)}
            </p>
          </div>
        ))}
      </fieldset>
      <Button type="submit" loading={busy}>
        {t('vault.save')}
      </Button>
    </form>
  );
}

function ExistingThumb({ photo }: { photo: VaultPhoto }) {
  const url = useVaultPhotoUrl(photo.thumb);
  return (
    <span className="block h-20 w-20 overflow-hidden rounded-lg bg-black/5">
      {url.data ? <img src={url.data} alt="" className="h-full w-full object-cover" /> : null}
    </span>
  );
}
