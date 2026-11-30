import { COLOR_HEX, type FamilyColor } from '@shared/limits';
import { cn } from '@/lib/utils';

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0]!, parts[parts.length - 1]!] : parts.slice(0, 1);
  return letters.map((p) => [...p][0]?.toUpperCase() ?? '').join('') || '?';
}

const SIZES = {
  sm: 'h-8 w-8 text-sm',
  md: 'h-10 w-10 text-base',
  lg: 'h-14 w-14 text-xl',
} as const;

/** Coloured circle with initials; the name is always shown beside it by the caller (F.4). */
export function Avatar({
  name,
  color,
  size = 'md',
  className,
}: {
  name: string;
  color: string;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-text',
        SIZES[size],
        className,
      )}
      style={{ backgroundColor: COLOR_HEX[color as FamilyColor] ?? COLOR_HEX.slate }}
    >
      {initials(name)}
    </span>
  );
}

export function FamilyAvatar({
  name,
  kind,
  value,
  size = 'md',
}: {
  name: string;
  kind: 'color' | 'emoji';
  value: string;
  size?: keyof typeof SIZES;
}) {
  if (kind === 'emoji') {
    return (
      <span
        aria-hidden
        className={cn(
          'inline-flex shrink-0 items-center justify-center rounded-full bg-primary/20',
          SIZES[size],
        )}
      >
        {value}
      </span>
    );
  }
  return <Avatar name={name} color={value} size={size} />;
}
