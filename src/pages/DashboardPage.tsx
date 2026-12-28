import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  TrendingUp,
  Package,
  AlertTriangle,
  Wallet,
  ShoppingCart,
  Boxes,
  BookOpenCheck,
  Receipt,
  RefreshCw,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { useApp } from '@/context/AppContext';
import { getDashboardMetrics } from '@/db/repositories/staffAndReportsRepo';
import { listSales, type SaleRow } from '@/db/repositories/salesRepo';
import { formatMoney } from '@/lib/money';

type Metrics = Awaited<ReturnType<typeof getDashboardMetrics>>;

export function DashboardPage() {
  const { db, shop } = useApp();
  const navigate = useNavigate();
  const [metrics, setMetrics] = React.useState<Metrics | null>(null);
  const [recentSales, setRecentSales] = React.useState<SaleRow[]>([]);
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(async () => {
    if (!db || !shop) return;
    setLoading(true);
    try {
      const [m, s] = await Promise.all([
        getDashboardMetrics(db, shop.id),
        listSales(db, shop.id, 8),
      ]);
      setMetrics(m);
      setRecentSales(s);
    } finally {
      setLoading(false);
    }
  }, [db, shop]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const currency = shop?.currency ?? 'PKR';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text-primary)]">Dashboard</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Live figures queried directly from SQLite for {shop?.name}.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
          <Button variant="primary" size="sm" onClick={() => navigate('/sales')}>
            <ShoppingCart className="h-3.5 w-3.5" />
            New Sale
          </Button>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Today&apos;s Sales</span>
            <TrendingUp className="h-4 w-4 text-[var(--accent)]" />
          </div>
          <div className="text-xl font-semibold text-[var(--text-primary)]">
            {formatMoney(metrics?.todaySalesMinor ?? 0, currency)}
          </div>
          <div className="text-[11px] text-[var(--text-secondary)]">
            {metrics?.todaySalesCount ?? 0} completed transaction(s) today
          </div>
        </Card>

        <Card className="p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Total Revenue</span>
            <Receipt className="h-4 w-4 text-[var(--accent)]" />
          </div>
          <div className="text-xl font-semibold text-[var(--text-primary)]">
            {formatMoney(metrics?.revenueMinor ?? 0, currency)}
          </div>
          <div className="text-[11px] text-[var(--text-secondary)]">
            Gross profit: {formatMoney(metrics?.grossProfitMinor ?? 0, currency)}
          </div>
        </Card>

        <Card className="p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Products & Alerts</span>
            <Package className="h-4 w-4 text-[var(--accent)]" />
          </div>
          <div className="text-xl font-semibold text-[var(--text-primary)]">
            {metrics?.totalProducts ?? 0}
          </div>
          <div className="text-[11px] flex items-center gap-1.5">
            {(metrics?.lowStockCount ?? 0) > 0 ? (
              <Badge variant="warning">
                <AlertTriangle className="h-3 w-3" />
                {metrics?.lowStockCount} low stock
              </Badge>
            ) : (
              <span className="text-[var(--text-secondary)]">All stock levels healthy</span>
            )}
          </div>
        </Card>

        <Card className="p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Net Profit</span>
            <Wallet className="h-4 w-4 text-[var(--accent)]" />
          </div>
          <div className="text-xl font-semibold text-[var(--text-primary)]">
            {formatMoney(metrics?.netProfitMinor ?? 0, currency)}
          </div>
          <div className="text-[11px] text-[var(--text-secondary)]">
            Expenses: {formatMoney(metrics?.expensesMinor ?? 0, currency)}
          </div>
        </Card>
      </div>

      {/* Secondary Summary */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
            <Boxes className="h-4 w-4 text-[var(--accent)]" />
            Inventory Valuation (Cost / Retail)
          </div>
          <div className="text-sm font-semibold text-[var(--text-primary)]">
            {formatMoney(metrics?.inventoryCostValueMinor ?? 0, currency)}
            <span className="text-[var(--text-secondary)] font-normal"> / </span>
            {formatMoney(metrics?.inventoryRetailValueMinor ?? 0, currency)}
          </div>
        </Card>

        <Card className="p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
            <BookOpenCheck className="h-4 w-4 text-[var(--accent)]" />
            Udhaar Outstanding Balance
          </div>
          <div className="text-sm font-semibold text-[var(--text-primary)]">
            {formatMoney(metrics?.udhaarOutstandingMinor ?? 0, currency)}
          </div>
        </Card>

        <Card className="p-4 flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => navigate('/products')}>
            Add Product
          </Button>
          <Button variant="secondary" size="sm" onClick={() => navigate('/inventory')}>
            Adjust Stock
          </Button>
          <Button variant="secondary" size="sm" onClick={() => navigate('/udhaar')}>
            Udhaar Ledger
          </Button>
        </Card>
      </div>

      {/* Recent Transactions */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Recent Sales</h2>
          <Button variant="ghost" size="sm" onClick={() => navigate('/sales')}>
            Open POS
          </Button>
        </div>
        {recentSales.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-[var(--text-secondary)]">
            No sales recorded yet. Complete your first sale in Sales / POS.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-secondary)]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Receipt</th>
                  <th className="px-4 py-2.5 font-medium">Customer</th>
                  <th className="px-4 py-2.5 font-medium">Payment</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium text-right">Total</th>
                  <th className="px-4 py-2.5 font-medium text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {recentSales.map((sale) => (
                  <tr key={sale.id} className="hover:bg-[var(--surface-raised)]/60">
                    <td className="px-4 py-2.5 font-mono font-medium">{sale.receipt_number}</td>
                    <td className="px-4 py-2.5 text-[var(--text-secondary)]">
                      {sale.customer_name || 'Walk-in Customer'}
                    </td>
                    <td className="px-4 py-2.5 capitalize">{sale.payment_method.replace('_', ' ')}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant={sale.status === 'refunded' ? 'danger' : 'success'}>
                        {sale.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-right font-medium">
                      {formatMoney(Number(sale.total_minor), currency)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-[var(--text-secondary)]">
                      {new Date(sale.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
