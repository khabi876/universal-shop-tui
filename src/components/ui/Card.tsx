import * as React from 'react';
import { cn } from '@/lib/utils';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  elevation?: 'surface' | 'raised' | 'inset';
}

export const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ className, elevation = 'surface', ...props }, ref) => {
    const surfaceClass =
      elevation === 'raised'
        ? 'clay-raised'
        : elevation === 'inset'
          ? 'clay-inset'
          : 'clay-surface';

    return (
      <div
        ref={ref}
        className={cn(surfaceClass, 'rounded-2xl', className)}
        {...props}
      />
    );
  },
);
Card.displayName = 'Card';
