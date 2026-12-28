import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { ThemeProvider } from '@/components/theme/ThemeProvider';
import { AppShell } from '@/components/layout/AppShell';
import { ThemesPage } from '@/pages/ThemesPage';

vi.mock('@/context/AppContext', () => ({
  useApp: () => ({
    db: null,
    shop: { id: 'shop-1', name: 'Demo Test Shop', currency: 'PKR', tax_bps: 0 },
    session: {
      userId: 'u-1',
      shopId: 'shop-1',
      roleId: 'r-1',
      roleName: 'Admin',
      permissions: ['*'],
      username: 'admin',
      fullName: 'Test Admin',
      terminalId: 't-1',
      terminalName: 'Main PC',
    },
    enabledModules: [],
    loading: false,
    error: null,
    syncState: 'offline',
    pendingSyncCount: 0,
    setSession: vi.fn(),
    setSyncState: vi.fn(),
    refreshShop: vi.fn(),
    refreshSyncCount: vi.fn(),
    logout: vi.fn(),
  }),
}));

function renderShell(initialEntries = ['/']) {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={initialEntries}>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<div>Home</div>} />
            <Route path="/themes" element={<ThemesPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </ThemeProvider>,
  );
}

describe('AppShell, navigation, theme, and command palette', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('renders navigation for all 12 modules plus Admin Control', () => {
    renderShell();
    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sales / POS' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Products' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Stock / Inventory' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'QR Codes' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Scanner' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Udhaar / Credit' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Suppliers' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Staff' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'History & Audit' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Themes' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Admin Control' })).toBeInTheDocument();
  });

  it('collapses and expands the sidebar', () => {
    renderShell();
    fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument();
    expect(window.localStorage.getItem('universal-shop-tui-sidebar-collapsed')).toBe('true');
  });

  it('opens the Command Palette with Ctrl+K and navigates to Themes', () => {
    renderShell();
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const searchInput = screen.getByRole('textbox', { name: 'Global command search' });
    fireEvent.change(searchInput, { target: { value: 'Themes' } });
    fireEvent.click(screen.getByRole('option', { name: /Themes/i }));
    expect(screen.getByRole('heading', { name: 'Themes' })).toBeInTheDocument();
  });

  it('persists dark theme selection on the Themes page', () => {
    renderShell(['/themes']);
    fireEvent.click(screen.getByRole('button', { name: /^Dark\s/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem('universal-shop-tui-theme')).toBe('dark');
  });
});
