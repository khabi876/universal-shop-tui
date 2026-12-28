import * as React from 'react';
import { Download, Search } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { useApp } from '@/context/AppContext';
import { listAuditLogs, type AuditLogRow } from '@/db/repositories/auditAndSync';
import { downloadCsv } from '@/lib/csv';

export function HistoryPage() {
  const { db, shop } = useApp();
  const [logs, setLogs] = React.useState<AuditLogRow[]>([]);
  const [search, setSearch] = React.useState('');

  React.useEffect(() => {
    if (!db || !shop) return;
    void listAuditLogs(db, shop.id, 200).then(setLogs);
  }, [db, shop]);

  const filtered = logs.filter((l) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      l.action.toLowerCase().includes(q) ||
      l.entity_type.toLowerCase().includes(q) ||
      (l.details_json ?? '').toLowerCase().includes(q)
    );
  });

  const exportCsv = () => {
    downloadCsv(
      'audit-history.csv',
      ['Timestamp', 'Action', 'Entity Type', 'Entity ID', 'Details'],
      filtered.map((l) => [l.created_at, l.action, l.entity_type, l.entity_id ?? '', l.details_json ?? '']),
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text-primary)]">History & Audit</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Immutable audit trail of sales, stock movements, staff edits, licensing, and settings changes.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={exportCsv} disabled={filtered.length === 0}>
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </Button>
      </div>

      <Card className="p-4">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-secondary)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by action or entity..."
            className="clay-inset h-9 w-full rounded-xl pl-9 pr-3 text-sm"
          />
        </div>
      </Card>

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--text-secondary)]">No audit events match your filter.</div>
        ) : (
          <div className="max-h-[500px] overflow-y-auto divide-y divide-[var(--border)]">
            {filtered.map((log) => (
              <div key={log.id} className="flex flex-wrap items-start justify-between gap-2 px-4 py-3 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <Badge variant="accent">{log.action}</Badge>
                    <span className="font-mono text-[10px] text-[var(--text-secondary)]">{log.entity_type}</span>
                  </div>
                  {log.details_json && (
                    <div className="font-mono text-[10px] text-[var(--text-secondary)] break-all">
                      {log.details_json}
                    </div>
                  )}
                </div>
                <span className="text-[11px] text-[var(--text-secondary)] shrink-0">
                  {new Date(log.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
