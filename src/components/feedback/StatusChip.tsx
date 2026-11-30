import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MinusCircle,
  Pin,
  Sparkles,
  XCircle,
  Bell,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export type ChipStatus =
  'done' | 'taken' | 'skipped' | 'missed' | 'overdue' | 'pinned' | 'ai_added' | 'upcoming' | 'due';

const META: Record<ChipStatus, { icon: typeof Clock; className: string }> = {
  done: { icon: CheckCircle2, className: 'bg-green-100 text-text border-success' },
  taken: { icon: CheckCircle2, className: 'bg-green-100 text-text border-success' },
  skipped: { icon: MinusCircle, className: 'bg-slate-100 text-text border-muted' },
  missed: { icon: XCircle, className: 'bg-red-100 text-text border-danger' },
  overdue: { icon: AlertTriangle, className: 'bg-amber-100 text-text border-accent' },
  pinned: { icon: Pin, className: 'bg-orange-100 text-text border-accent' },
  ai_added: { icon: Sparkles, className: 'bg-sky-100 text-text border-primary' },
  upcoming: { icon: Clock, className: 'bg-surface text-text border-border' },
  due: { icon: Bell, className: 'bg-sky-100 text-text border-primary' },
};

/** Always an icon, a word and a colour, never colour alone (F.4). */
export function StatusChip({
  status,
  label,
  className,
}: {
  status: ChipStatus;
  label?: string;
  className?: string;
}) {
  const { t } = useTranslation();
  const meta = META[status];
  const Icon = meta.icon;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-sm font-medium',
        meta.className,
        className,
      )}
    >
      <Icon className="h-4 w-4" aria-hidden />
      {label ?? t(`status.${status}`)}
    </span>
  );
}
