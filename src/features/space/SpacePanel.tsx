import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Mic, MicOff, PhoneOff, Video, VideoOff } from 'lucide-react';
import { Sheet } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import { useSpace } from './context';
import type { SpaceMember } from './mesh';

function StreamVideo({ stream, mirror, label }: { stream: MediaStream; mirror?: boolean; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.srcObject = stream;
    void el.play().catch(() => undefined);
  }, [stream]);
  // Sound plays from the shell's audio elements, so the picture is always muted.
  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted
      aria-label={label}
      className={cn('h-full w-full rounded-lg bg-black object-cover', mirror && '-scale-x-100')}
    />
  );
}

function Tile({ member, me }: { member: SpaceMember; me: boolean }) {
  const { t } = useTranslation();
  const space = useSpace();
  const speaking = space.speaking.has(member.sid);
  const muted = me ? space.muted : member.muted;
  const local = useMemo(() => (space.camera ? new MediaStream([space.camera]) : null), [space.camera]);
  const remote = me ? null : space.remoteStream(member.sid);
  const state = me ? 'connected' : space.peerState(member.sid);
  const name = me ? t('space.you', { name: member.name }) : member.name;
  const picture = me ? local : member.camera ? remote : null;
  return (
    <li
      data-testid="space-tile"
      data-name={member.name}
      data-speaking={speaking || undefined}
      className={cn(
        'relative flex aspect-video flex-col items-center justify-center overflow-hidden rounded-lg bg-black/5 ring-offset-2',
        speaking && 'ring-4 ring-success',
      )}
    >
      {picture ? (
        <StreamVideo stream={picture} mirror={me} label={name} />
      ) : (
        <Avatar name={member.name} color={member.color} size="lg" />
      )}
      <div className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-black/50 px-2 py-1 text-sm text-white">
        <span className="truncate">{name}</span>
        {muted ? <MicOff className="h-4 w-4 shrink-0" aria-label={t('space.muted')} /> : null}
        {speaking ? <span className="sr-only">{t('space.speaking')}</span> : null}
        {state === 'failed' ? (
          <span className="ml-auto shrink-0">{t('space.failed')}</span>
        ) : state !== 'connected' ? (
          <span className="ml-auto shrink-0">{t('space.connecting')}</span>
        ) : null}
      </div>
    </li>
  );
}

/** The family space room (DEC-45), opened from the header button or the pill. */
export default function SpacePanel() {
  const { t } = useTranslation();
  const space = useSpace();
  const joined = Boolean(space.mySid);
  const me = space.members.find((m) => m.sid === space.mySid);
  const others = space.members.filter((m) => m.sid !== space.mySid);
  const failed = joined ? others.filter((m) => space.peerState(m.sid) === 'failed') : [];
  const error = space.error
    ? t(`space.errors.${space.error.key}`, { device: t(`space.errors.${space.error.device}`) })
    : null;

  return (
    <Sheet open={space.panelOpen} onOpenChange={space.setPanelOpen} title={t('space.title')}>
      <div className="flex flex-col gap-4">
        {error ? (
          <p role="alert" className="rounded-lg border border-danger bg-danger/10 p-3">
            {error}
          </p>
        ) : null}
        {joined ? (
          <>
            {failed.length > 0 ? (
              <p role="status" className="rounded-lg border border-border bg-black/5 p-3">
                {t(space.relay ? 'space.failedHelp' : 'space.failedHelpNoRelay', {
                  names: failed.map((m) => m.name).join(', '),
                })}
              </p>
            ) : null}
            <ul aria-label={t('space.here')} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {me ? <Tile member={me} me /> : null}
              {others.map((m) => (
                <Tile key={m.sid} member={m} me={false} />
              ))}
            </ul>
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="secondary" aria-pressed={space.muted} onClick={space.toggleMute}>
                {space.muted ? <MicOff className="h-5 w-5" aria-hidden /> : <Mic className="h-5 w-5" aria-hidden />}
                {space.muted ? t('space.unmute') : t('space.mute')}
              </Button>
              <Button variant="secondary" aria-pressed={Boolean(space.camera)} onClick={() => void space.toggleCamera()}>
                {space.camera ? <VideoOff className="h-5 w-5" aria-hidden /> : <Video className="h-5 w-5" aria-hidden />}
                {space.camera ? t('space.cameraOff') : t('space.cameraOn')}
              </Button>
              <Button variant="destructive" onClick={space.leave}>
                <PhoneOff className="h-5 w-5" aria-hidden />
                {t('space.leave')}
              </Button>
            </div>
          </>
        ) : (
          <>
            <p>{t('space.intro')}</p>
            {others.length > 0 ? (
              <section aria-label={t('space.here')}>
                <h3 className="mb-2 font-semibold">{t('space.here')}</h3>
                <ul className="flex flex-col gap-2">
                  {others.map((m) => (
                    <li key={m.sid} className="flex items-center gap-2">
                      <Avatar name={m.name} color={m.color} size="sm" />
                      <span>{m.name}</span>
                      {m.muted ? <MicOff className="h-4 w-4" aria-label={t('space.muted')} /> : null}
                    </li>
                  ))}
                </ul>
              </section>
            ) : (
              <p className="text-muted">{t('space.empty')}</p>
            )}
            <Button
              onClick={() => void space.join()}
              disabled={!space.ready}
              loading={space.joining}
              className="self-start"
            >
              <Mic className="h-5 w-5" aria-hidden />
              {space.joining ? t('space.joining') : t('space.join')}
            </Button>
            {!space.ready ? <p className="text-sm text-muted">{t('space.notReady')}</p> : null}
          </>
        )}
        <p className="text-sm text-muted">{t('space.background')}</p>
      </div>
    </Sheet>
  );
}
