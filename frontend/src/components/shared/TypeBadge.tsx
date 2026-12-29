import { cn } from '@/lib/utils';

const TYPE_DOT_COLORS: Record<string, string> = {
  string: 'bg-emerald-600 dark:bg-emerald-400',
  hash: 'bg-blue-700 dark:bg-blue-400',
  list: 'bg-amber-700 dark:bg-amber-400',
  set: 'bg-violet-700 dark:bg-violet-400',
  zset: 'bg-pink-700 dark:bg-pink-400',
  stream: 'bg-orange-700 dark:bg-orange-400',
  json: 'bg-teal-700 dark:bg-teal-400',
  'rejson-rl': 'bg-teal-700 dark:bg-teal-400',
};

const TYPE_LABELS: Record<string, string> = {
  string: 'STR',
  hash: 'HASH',
  list: 'LIST',
  set: 'SET',
  zset: 'ZSET',
  stream: 'STREAM',
  json: 'JSON',
  'rejson-rl': 'JSON',
};

export interface TypeBadgeProps {
  type: string;
  className?: string;
}

export function TypeBadge({ type, className }: TypeBadgeProps) {
  const key = type.toLowerCase();
  const label = TYPE_LABELS[key] ?? type.toUpperCase();
  const dotColor = TYPE_DOT_COLORS[key] ?? 'bg-muted-foreground';

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold tracking-wider text-muted-foreground',
        className,
      )}
      data-testid={`type-badge-${key}`}
    >
      <span className={cn('size-1.5 shrink-0 rounded-full', dotColor)} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
