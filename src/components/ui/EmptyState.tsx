import * as React from 'react';
import { Card } from './Card';
import { Badge } from './Badge';

export interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  badge?: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon, title, description, badge, action }: EmptyStateProps) {
  return (
    <Card elevation="surface" className="flex flex-col items-center justify-center p-10 text-center">
      <div className="clay-raised mb-4 flex h-12 w-12 items-center justify-center rounded-2xl text-[var(--accent)]">
        {icon}
      </div>
      {badge && (
        <Badge variant="accent" className="mb-2">
          {badge}
        </Badge>
      )}
      <h2 className="text-base font-semibold text-[var(--text-primary)]">{title}</h2>
      <p className="mt-1.5 max-w-md text-sm text-[var(--text-secondary)]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </Card>
  );
}
