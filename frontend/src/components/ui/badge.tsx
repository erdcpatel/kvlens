import { cva, type VariantProps } from 'class-variance-authority';
import type * as React from 'react';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-wide transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary/15 text-sky-700 dark:text-sky-300',
        secondary: 'border-transparent bg-secondary text-secondary-foreground',
        destructive: 'border-red-500/35 bg-red-500/12 text-red-700 dark:text-red-400',
        outline: 'border-border text-foreground',
        success: 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-400',
        warning: 'border-amber-500/35 bg-amber-500/12 text-amber-800 dark:text-amber-300',
        purple: 'border-purple-500/35 bg-purple-500/12 text-purple-700 dark:text-purple-300',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { badgeVariants };
