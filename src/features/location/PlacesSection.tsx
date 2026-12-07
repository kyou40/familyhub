import { lazy, Suspense, useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Crosshair, MapPinned, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FormAlert, TextAreaField, TextField } from '@/components/ui/field';
import { Sheet } from '@/components/ui/sheet';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';
import { useToast } from '@/components/feedback/Toaster';
import { toAppError } from '@/lib/errors';
import { rpc } from '@/lib/rpc';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import type { LocationShare } from './api';
import { currentPosition } from './api';
import { mapsLink, reverseGeocode } from './address';
import { looksLikeMapsLink } from '@shared/mapLink';
import { placeFromShare } from './mapShare';
import { CollapsibleHeader } from '@/components/ui/collapsible';
import { useRememberedOpen } from '@/components/ui/useRememberedOpen';
import { addStrings } from '@/i18n';
import strings from '@/i18n/places.en.json';

addStrings(strings);
import {
  deletePlace,
  findPlace,
  PLACE_ICONS,
  savePlace,
  searchAddress,
  usePlaces,
  type FamilyPlace,
  type PlaceDraft,
  type PlaceIcon,
  type SearchHit,
} from './places';

const MapView = lazy(() => import('./MapView'));

/**
 * The shared family map (DEC-25): saved places every member sees and can change, plus the
 * live pins of members sharing their location with me. Add a place by tapping the map,
 * searching an address, or using where you are now.
 */
export function PlacesSection({
  shares,
  names,
  now,
  actions,
  belowMap,
}: {
  shares: LocationShare[];
  names: Record<string, string>;
  now: string;
  /** Buttons shown beside Add place (Share location, DEC-30). */
  actions?: ReactNode;
  /** Shown right under the map (who is sharing, DEC-30). */
  belowMap?: ReactNode;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const places = usePlaces();
  const [picking, setPicking] = useState(false);
  const [draft, setDraft] = useState<PlaceDraft | null>(null);
  const [editing, setEditing] = useState(false);
  const [focus, setFocus] = useState<{ lat: number; lng: number; at: number } | null>(null);
  const [removing, setRemoving] = useState<FamilyPlace | null>(null);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [shareMiss, setShareMiss] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [filter, setFilter] = useState<PlaceIcon | 'all'>('all');
  const [listOpen, setListOpen] = useRememberedOpen('fh.places.listOpen', true);

  /** A point was chosen: open the form, keeping what was typed when moving a place. */
  // A place card from the chat (DEC-26): its name and kind fill the form.
  const fromCard = useRef<{ id: string; name: string; icon: PlaceIcon } | null>(null);
  // A place pasted from Google Maps (DEC-46): its name and address fill the form.
  const pasted = useRef<{ name: string | null; address: string | null } | null>(null);
  const [params, setParams] = useSearchParams();

  const choose = useCallback(async (lat: number, lng: number, label?: string) => {
    setPicking(false);
    setHits(null);
    // A paste fills in the next point chosen only, not a later move of another place.
    const share = pasted.current;
    pasted.current = null;
    label ??= share?.address ?? undefined;
    setDraft((d) => ({
      id: d?.id ?? null,
      name: d?.name ?? fromCard.current?.name ?? share?.name ?? '',
      icon: d?.icon ?? fromCard.current?.icon ?? 'pin',
      note: d?.note ?? '',
      lat,
      lng,
      address: label ?? null,
    }));
    setEditing(true);
    if (!label) {
      const address = await reverseGeocode(lat, lng);
      setDraft((d) => (d && d.lat === lat && d.lng === lng ? { ...d, address } : d));
    }
  }, []);

  // Opened from a place card: look the address up; if it is found, the form opens on it,
  // otherwise the member finishes the search or taps the map.
  const cardId = params.get('suggestion');
  useEffect(() => {
    if (!cardId) return;
    setParams((p) => {
      p.delete('suggestion');
      return p;
    }, { replace: true });
    void (async () => {
      const { data } = await supabase
        .from('ai_suggestions')
        .select('id, kind, title, details, status')
        .eq('id', cardId)
        .maybeSingle();
      const card = data as {
        id: string;
        kind: string;
        title: string;
        details: { address?: string; icon?: string; link?: string };
        status: string;
      } | null;
      if (!card || card.kind !== 'place' || card.status !== 'open') return;
      const icon = (card.details.icon && card.details.icon in PLACE_ICONS ? card.details.icon : 'pin') as PlaceIcon;
      fromCard.current = { id: card.id, name: card.title, icon };
      const address = card.details.address ?? '';
      // DEC-46: a card for a Google Maps link reads the link as a paste does (DEC-54 keeps it in details.link).
      const link = card.details.link ?? [address, card.title].find((x) => /https?:\/\/\S/.test(x) || looksLikeMapsLink(x));
      const shared = link ? await placeFromShare(/^https?:\/\//i.test(link.trim()) ? link : `https://${link.trim()}`) : null;
      if (shared) {
        const name = looksLikeMapsLink(card.title) ? (shared.name ?? '') : card.title;
        fromCard.current = { id: card.id, name, icon };
        setDraft(null);
        setQuery(link!);
        document.getElementById('loc-places')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
        if (shared.lat !== null && shared.lng !== null) {
          setFocus({ lat: shared.lat, lng: shared.lng, at: Date.now() });
          await choose(shared.lat, shared.lng, shared.address ?? undefined);
        } else {
          pasted.current = { name: shared.name, address: shared.address };
          setShareMiss(shared.name ?? shared.address ?? '');
          setHits([]);
          setPicking(true);
        }
        return;
      }
      setDraft(null);
      setQuery(address || card.title);
      const hit = await findPlace(card.title, address);
      document.getElementById('loc-places')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      if (hit) {
        setFocus({ lat: hit.lat, lng: hit.lng, at: Date.now() });
        await choose(hit.lat, hit.lng, address || hit.label);
      } else {
        setHits([]);
        setPicking(true);
      }
    })();
  }, [cardId, choose, setParams]);

  const startAdding = () => {
    fromCard.current = null;
    pasted.current = null;
    setDraft(null);
    setQuery('');
    setHits(null);
    setPicking(true);
  };

  const search = (e: FormEvent) => {
    e.preventDefault();
    void lookUp(query);
  };

  const lookUp = async (text: string) => {
    if (!text.trim()) return;
    setSearching(true);
    setShareMiss(null);
    try {
      // Pasted from Google Maps' Share: the name, the full address and the pin (DEC-46).
      const shared = await placeFromShare(text);
      pasted.current = shared && { name: shared.name, address: shared.address };
      if (shared && shared.lat !== null && shared.lng !== null) {
        setFocus({ lat: shared.lat, lng: shared.lng, at: Date.now() });
        await choose(shared.lat, shared.lng);
        return;
      }
      if (shared) {
        setHits([]);
        setShareMiss(shared.name ?? shared.address ?? '');
        return;
      }
      setHits(await searchAddress(text.trim()));
    } catch {
      setHits([]);
    } finally {
      setSearching(false);
    }
  };

  const locateMe = async () => {
    setLocating(true);
    try {
      const pos = await currentPosition();
      await choose(pos.coords.latitude, pos.coords.longitude);
    } catch (e) {
      toast.error(t((e as Error).message === 'denied' ? 'location.denied' : 'location.unavailable'));
    } finally {
      setLocating(false);
    }
  };

  const onPlace = useCallback(
    (p: FamilyPlace) => {
      // A pin tapped on the map opens the folded list at that place (DEC-43).
      setListOpen(true);
      window.requestAnimationFrame(() =>
        document.getElementById(`place-${p.id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }),
      );
    },
    [setListOpen],
  );

  const remove = async () => {
    if (!removing) return;
    try {
      await deletePlace(removing.id);
      await queryClient.invalidateQueries({ queryKey: ['family_places'] });
    } catch (e) {
      toast.error(toAppError(e).message);
    } finally {
      setRemoving(null);
    }
  };

  const all = places.data ?? [];
  // DEC-26: filter by kind of place; only kinds the family uses are offered.
  const kinds = (Object.keys(PLACE_ICONS) as PlaceIcon[]).filter((k) => all.some((p) => p.icon === k));
  const active = filter !== 'all' && kinds.includes(filter) ? filter : 'all';
  const list = active === 'all' ? all : all.filter((p) => p.icon === active);

  return (
    <section aria-labelledby="loc-places" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="loc-places" className="text-xl font-semibold">
          {t('places.title')}
        </h2>
        <div className="flex flex-wrap gap-2">
          {actions}
          {!picking ? (
            <Button onClick={startAdding}>
              <Plus className="h-5 w-5" aria-hidden />
              {t('places.add')}
            </Button>
          ) : null}
        </div>
      </div>

      {picking ? (
        <div className="flex flex-col gap-3 rounded-lg border-2 border-primary/40 bg-primary-soft/40 p-3" role="region" aria-label={t('places.pickTitle')}>
          <p className="font-medium">{t('places.pickHint')}</p>
          <form onSubmit={search} className="flex items-end gap-2">
            <TextField
              label={t('places.search')}
              hint={t('places.searchHint')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onPaste={(e) => {
                // A Google Maps share is looked up as soon as it is pasted.
                const text = e.clipboardData.getData('text');
                if (/https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|(www\.|maps\.)?google\.)/.test(text)) {
                  e.preventDefault();
                  // A one-line box: keep the share's lines apart (name · address · link).
                  const line = text.trim().replace(/\s*[\r\n]+\s*/g, ' · ');
                  setQuery(line);
                  void lookUp(line);
                }
              }}
              className="flex-1"
              autoComplete="off"
            />
            <Button type="submit" variant="secondary" loading={searching} aria-label={t('places.searchGo')}>
              <Search className="h-5 w-5" aria-hidden />
            </Button>
          </form>
          {hits ? (
            hits.length === 0 ? (
              <p className="text-sm text-muted">
                {shareMiss !== null ? t('places.shareNoPin', { name: shareMiss }) : t('places.noHits')}
              </p>
            ) : (
              <ul className="flex flex-col gap-1">
                {hits.map((h) => (
                  <li key={`${h.lat},${h.lng}`}>
                    <button
                      type="button"
                      className="min-h-touch w-full rounded-md px-2 text-left hover:bg-black/5"
                      onClick={() => {
                        setFocus({ lat: h.lat, lng: h.lng, at: Date.now() });
                        void choose(h.lat, h.lng, h.label);
                      }}
                    >
                      {h.label}
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" loading={locating} onClick={() => void locateMe()}>
              <Crosshair className="h-5 w-5" aria-hidden />
              {t('places.useHere')}
            </Button>
            <Button variant="ghost" onClick={() => setPicking(false)}>
              {t('common.cancel')}
            </Button>
          </div>
        </div>
      ) : null}

      <Suspense fallback={<p role="status">{t('common.loading')}</p>}>
        <MapView
          shares={shares}
          names={names}
          now={now}
          places={list}
          focus={focus}
          draft={draft && (picking || editing) ? draft : null}
          onPick={picking ? (lat, lng) => void choose(lat, lng) : undefined}
          onPlace={onPlace}
        />
      </Suspense>

      {belowMap}

      {/* DEC-43: the saved places fold away under their heading; the map still shows them. */}
      {all.length > 0 ? (
        <CollapsibleHeader open={listOpen} onToggle={() => setListOpen(!listOpen)} controls="places-saved" count={all.length}>
          {t('places.list')}
        </CollapsibleHeader>
      ) : null}

      {all.length === 0 || listOpen ? (
        <div id="places-saved" className="flex flex-col gap-3">
      {/* DEC-32: the map first, then the filter right above the list it filters. */}
      {kinds.length > 1 ? (
        <div role="group" aria-label={t('places.filter')} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {(['all', ...kinds] as const).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={active === k}
              onClick={() => setFilter(k)}
              className={cn(
                'flex min-h-touch shrink-0 items-center gap-1.5 rounded-full border-2 px-3 text-sm',
                active === k ? 'border-primary bg-primary-soft font-semibold' : 'border-border',
              )}
            >
              {k === 'all' ? null : <span aria-hidden>{PLACE_ICONS[k]}</span>}
              {k === 'all' ? t('places.all') : t(`places.icons.${k}`)}
              <span className="text-muted">{k === 'all' ? all.length : all.filter((p) => p.icon === k).length}</span>
            </button>
          ))}
        </div>
      ) : null}

      {list.length === 0 ? (
        <p className="text-muted">{t('places.empty')}</p>
      ) : (
        <ul className="flex flex-col gap-2" aria-label={t('places.list')}>
          {list.map((p) => (
            <li key={p.id} id={`place-${p.id}`} className="flex flex-col gap-1 rounded-lg border-2 border-border p-3">
              <div className="flex items-start gap-3">
                <span className="text-2xl leading-none" aria-hidden>
                  {PLACE_ICONS[p.icon] ?? PLACE_ICONS.pin}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="break-words font-semibold">{p.name}</p>
                  {p.address ? <p className="break-words text-sm text-muted">{p.address}</p> : null}
                  {p.note ? <p className="whitespace-pre-wrap break-words text-sm">{p.note}</p> : null}
                  <p className="text-xs text-muted">
                    {t('places.addedBy', { name: (p.created_by && names[p.created_by]) || t('common.formerMember') })}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => setFocus({ lat: p.lat, lng: p.lng, at: Date.now() })}>
                  <MapPinned className="h-4 w-4" aria-hidden />
                  {t('places.show')}
                </Button>
                <a
                  href={mapsLink(p.lat, p.lng)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[2.25rem] items-center px-2 text-sm underline underline-offset-4"
                >
                  {t('chat.location.open')}
                </a>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={t('places.editNamed', { name: p.name })}
                  onClick={() => {
                    setDraft({ id: p.id, name: p.name, icon: p.icon, note: p.note ?? '', lat: p.lat, lng: p.lng, address: p.address });
                    setEditing(true);
                  }}
                >
                  <Pencil className="h-4 w-4" aria-hidden />
                  {t('places.edit')}
                </Button>
                <Button size="sm" variant="ghost" aria-label={t('places.removeNamed', { name: p.name })} onClick={() => setRemoving(p)}>
                  <Trash2 className="h-4 w-4" aria-hidden />
                  {t('places.remove')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
        </div>
      ) : null}

      <Sheet
        open={editing}
        onOpenChange={(o) => {
          setEditing(o);
          if (!o) setDraft(null);
        }}
        title={draft?.id ? t('places.editTitle') : t('places.newTitle')}
      >
        {editing && draft ? (
          <PlaceForm
            draft={draft}
            onChange={setDraft}
            onMove={() => {
              setEditing(false);
              setPicking(true);
            }}
            onSaved={() => {
              setEditing(false);
              setDraft(null);
              const card = fromCard.current;
              fromCard.current = null;
              if (card) {
                void rpc('accept_place_suggestion', { p_id: card.id })
                  .catch(() => undefined)
                  .then(() => queryClient.invalidateQueries({ queryKey: ['ai_suggestions'] }));
              }
              void queryClient.invalidateQueries({ queryKey: ['family_places'] });
            }}
          />
        ) : null}
      </Sheet>

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={t('places.removeTitle')}
        body={t('places.removeBody', { name: removing?.name ?? '' })}
        confirmLabel={t('places.remove')}
        onConfirm={() => void remove()}
      />
    </section>
  );
}

function PlaceForm({
  draft,
  onChange,
  onMove,
  onSaved,
}: {
  draft: PlaceDraft;
  onChange: (d: PlaceDraft) => void;
  onMove: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | undefined>();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const name = draft.name.trim();
    if (!name || name.length > 60) {
      setNameError(t('places.nameError'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await savePlace({ ...draft, name, note: draft.note.trim().slice(0, 200) });
      onSaved();
    } catch (err) {
      setError(toAppError(err).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => void submit(e)} noValidate>
      {error ? <FormAlert message={error} /> : null}
      <TextField
        label={t('places.name')}
        value={draft.name}
        onChange={(e) => onChange({ ...draft, name: e.target.value })}
        maxLength={60}
        required
        // eslint-disable-next-line jsx-a11y/no-autofocus -- the member just chose where the place is
        autoFocus
        error={nameError}
      />
      <fieldset className="flex flex-col gap-2">
        <legend className="font-medium">{t('places.icon')}</legend>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(PLACE_ICONS) as PlaceIcon[]).map((icon) => (
            <label
              key={icon}
              className={cn(
                'flex min-h-touch cursor-pointer items-center gap-1.5 rounded-full border-2 px-3',
                draft.icon === icon ? 'border-primary bg-primary-soft' : 'border-border',
              )}
            >
              <input
                type="radio"
                name="place-icon"
                className="sr-only"
                checked={draft.icon === icon}
                onChange={() => onChange({ ...draft, icon })}
              />
              <span aria-hidden>{PLACE_ICONS[icon]}</span>
              {t(`places.icons.${icon}`)}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-col gap-1">
        <p className="font-medium">{t('places.where')}</p>
        <p className="text-sm text-muted">{draft.address ?? t('places.findingAddress')}</p>
        <Button type="button" size="sm" variant="secondary" className="self-start" onClick={onMove}>
          <Crosshair className="h-4 w-4" aria-hidden />
          {t('places.move')}
        </Button>
      </div>
      <TextAreaField
        label={t('places.note')}
        hint={t('places.noteHint')}
        value={draft.note}
        maxLength={200}
        onChange={(e) => onChange({ ...draft, note: e.target.value })}
      />
      <Button type="submit" loading={busy}>
        {t('places.save')}
      </Button>
    </form>
  );
}
