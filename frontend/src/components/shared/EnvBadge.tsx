import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export interface EnvBadgeProps {
  env?: string | null;
  className?: string;
}

const ENV_STYLES: Record<string, string> = {
  PROD: 'border-red-500/40 bg-red-500/15 text-red-400',
  UAT: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  STAGING: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  DEV: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  LOCAL: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
};

export function EnvBadge({ env, className }: EnvBadgeProps) {
  const normalized = (env || 'LOCAL').toUpperCase();
  const style = ENV_STYLES[normalized] ?? 'border-border bg-secondary text-secondary-foreground';
  return (
    <Badge
      variant="outline"
      className={cn('px-1.5 py-0 text-[10px] font-bold uppercase tracking-wider', style, className)}
      data-testid="env-badge"
    >
      {normalized}
    </Badge>
  );
}
