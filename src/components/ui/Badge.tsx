import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-lg px-2 py-0.5 text-[11px] font-medium border whitespace-nowrap',
  {
    variants: {
      variant: {
        neutral:
          'bg-[var(--surface-raised)] text-[var(--text-secondary)] border-[var(--border)]',
        accent:
          'bg-[var(--accent)]/12 text-[var(--accent)] border-[var(--accent)]/25',
        warning:
          'bg-[var(--warning)]/12 text-[var(--warning)] border-[var(--warning)]/25',
        danger:
          'bg-[var(--danger)]/12 text-[var(--danger)] border-[var(--danger)]/25',
        success:
          'bg-[var(--success)]/12 text-[var(--success)] border-[var(--success)]/25',
      },
    },
    defaultVariants: {
      variant: 'neutral',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
