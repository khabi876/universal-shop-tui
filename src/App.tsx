import { Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { useApp } from '@/context/AppContext';
import { OnboardingPage } from '@/pages/OnboardingPage';
import { LoginPage } from '@/pages/LoginPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { ProductsPage } from '@/pages/ProductsPage';
import { InventoryPage } from '@/pages/InventoryPage';
import { SalesPosPage } from '@/pages/SalesPosPage';
import { UdhaarPage } from '@/pages/UdhaarPage';
import { SuppliersPage } from '@/pages/SuppliersPage';
import { StaffPage } from '@/pages/StaffPage';
import { QrCodePage } from '@/pages/QrCodePage';
import { ScannerPage } from '@/pages/ScannerPage';
import { HistoryPage } from '@/pages/HistoryPage';
import { ThemesPage } from '@/pages/ThemesPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { AdminControlPage } from '@/pages/AdminControlPage';

export default function App() {
  const { loading, error, shop, session } = useApp();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--text-secondary)] gap-2 text-sm">
        <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
        Initializing local SQLite database...
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] p-6">
        <div className="clay-surface max-w-md rounded-2xl p-6 space-y-2 text-sm">
          <h1 className="font-semibold text-[var(--danger)]">Database Initialization Error</h1>
          <p className="text-xs text-[var(--text-secondary)]">{error}</p>
        </div>
      </div>
    );
  }

  if (!shop) {
    return <OnboardingPage />;
  }

  if (!session) {
    return <LoginPage />;
  }

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<DashboardPage />} />
        <Route path="/products" element={<ProductsPage />} />
        <Route path="/inventory" element={<InventoryPage />} />
        <Route path="/sales" element={<SalesPosPage />} />
        <Route path="/udhaar" element={<UdhaarPage />} />
        <Route path="/suppliers" element={<SuppliersPage />} />
        <Route path="/staff" element={<StaffPage />} />
        <Route path="/qr" element={<QrCodePage />} />
        <Route path="/scanner" element={<ScannerPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/themes" element={<ThemesPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/admin" element={<AdminControlPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
