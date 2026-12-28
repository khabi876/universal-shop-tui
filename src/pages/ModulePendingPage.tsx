import { EmptyState } from '@/components/ui/EmptyState';
import { Card } from '@/components/ui/Card';
import { ModuleIcon } from '@/components/layout/ModuleIcon';
import type { AppModuleDefinition } from '@/config/modules';

export function ModulePendingPage({ module }: { module: AppModuleDefinition }) {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-[var(--text-primary)]">
          {module.label}
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          {module.shortDescription}
        </p>
      </div>

      <EmptyState
        icon={<ModuleIcon name={module.icon} className="h-6 w-6" />}
        badge={`Scheduled for Milestone ${module.milestone}`}
        title={`${module.label} module is awaiting SQLite integration`}
        description="No sample statistics, fake records, or decorative controls are shown here. Real persistent CRUD, validation, and database queries for this module will be implemented in its dedicated milestone."
      />

      <Card elevation="inset" className="px-4 py-3 text-xs text-[var(--text-secondary)]">
        Route: <code className="font-mono text-[var(--text-primary)]">{module.path}</code>
        {' · '}
        Module ID: <code className="font-mono text-[var(--text-primary)]">{module.id}</code>
        {module.adminOnly && ' · Restricted to Shop Administrators'}
      </Card>
    </div>
  );
}
