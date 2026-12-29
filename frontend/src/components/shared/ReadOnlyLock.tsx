import { Lock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export interface ReadOnlyLockProps {
  className?: string;
  label?: string;
}

export function ReadOnlyLock({ className, label = 'READ ONLY' }: ReadOnlyLockProps) {
  return (
    <Badge
      variant="warning"
      className={cn('gap-1 px-1.5 py-0 text-[10px] font-bold uppercase tracking-wider', className)}
      data-testid="readonly-badge"
    >
      <Lock className="size-3" />
      <span>{label}</span>
    </Badge>
  );
}
