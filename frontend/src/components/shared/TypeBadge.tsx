import { cn } from '@/lib/utils';

const TYPE_STYLES: Record<string, string> = {
  string:
    'border-emerald-600/30 bg-emerald-500/12 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/12 dark:text-emerald-300',
  hash: 'border-sky-600/30 bg-sky-500/12 text-sky-700 dark:border-sky-400/30 dark:bg-sky-400/12 dark:text-sky-300',
  list: 'border-amber-600/30 bg-amber-500/12 text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/12 dark:text-amber-300',
  set: 'border-violet-600/30 bg-violet-500/12 text-violet-700 dark:border-violet-400/30 dark:bg-violet-400/12 dark:text-violet-300',
  zset: 'border-pink-600/30 bg-pink-500/12 text-pink-700 dark:border-pink-400/30 dark:bg-pink-400/12 dark:text-pink-300',
  stream:
    'border-orange-600/30 bg-orange-500/12 text-orange-800 dark:border-orange-400/30 dark:bg-orange-400/12 dark:text-orange-300',
  json: 'border-teal-600/30 bg-teal-500/12 text-teal-700 dark:border-teal-400/30 dark:bg-teal-400/12 dark:text-teal-300',
  'rejson-rl':
    'border-teal-600/30 bg-teal-500/12 text-teal-700 dark:border-teal-400/30 dark:bg-teal-400/12 dark:text-teal-300',
};

export interface TypeBadgeProps {
  type: string;
  className?: string;
}

export function TypeBadge({ type, className }: TypeBadgeProps) {
  const key = type.toLowerCase();
  const label = key === 'rejson-rl' ? 'JSON' : type.toUpperCase();
  const style = TYPE_STYLES[key] ?? 'border-border bg-secondary text-secondary-foreground';

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider',
        style,
        className,
      )}
      data-testid={`type-badge-${key}`}
    >
      {label}
    </span>
  );
}
