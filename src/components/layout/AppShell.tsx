import * as React from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Store,
  Search,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
  WifiOff,
  Wifi,
  UserCircle2,
  LogOut,
} from 'lucide-react';
import { APP_MODULES, MODULE_GROUPS } from '@/config/modules';
import { ModuleIcon } from '@/components/layout/ModuleIcon';
import { CommandPalette } from '@/components/layout/CommandPalette';
import { useTheme } from '@/components/theme/ThemeProvider';
import { useApp } from '@/context/AppContext';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/utils';

const SIDEBAR_STORAGE_KEY = 'universal-shop-tui-sidebar-collapsed';

function readSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function AppShell() {
  const location = useLocation();
  const { resolvedTheme, setMode } = useTheme();
  const { shop, session, enabledModules, syncState, pendingSyncCount, logout } = useApp();
  const [collapsed, setCollapsed] = React.useState<boolean>(() => readSidebarCollapsed());
  const [paletteOpen, setPaletteOpen] = React.useState(false);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors.
      }
      return next;
    });
  };

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const visibleModules = React.useMemo(() => {
    return APP_MODULES.filter((mod) => {
      if (mod.adminOnly && session && session.roleName.toLowerCase() !== 'admin') return false;
      if (enabledModules.length === 0) return true;
      if (mod.adminOnly || mod.id === 'dashboard' || mod.id === 'settings' || mod.id === 'themes') return true;
      return enabledModules.includes(mod.id);
    });
  }, [enabledModules, session]);

  const currentModule =
    visibleModules.find((m) =>
      m.path === '/' ? location.pathname === '/' : location.pathname.startsWith(m.path),
    ) ?? APP_MODULES[0]!;

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[var(--bg)] text-[var(--text-primary)]">
      <aside
        className={cn(
          'clay-surface flex h-full shrink-0 flex-col border-y-0 border-l-0 transition-[width] duration-200',
          collapsed ? 'w-[72px]' : 'w-[248px]',
        )}
        aria-label="Primary navigation"
      >
        <div className="flex h-14 items-center justify-between gap-2 border-b border-[var(--border)] px-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="clay-raised flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--accent)]">
              <Store className="h-5 w-5" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold leading-tight">
                  {shop?.name ?? 'Universal Shop TUI'}
                </div>
                <div className="truncate text-[11px] text-[var(--text-secondary)]">
                  {session?.terminalName ?? 'Local terminal'}
                </div>
              </div>
            )}
          </div>
          {!collapsed && (
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleCollapsed}
              aria-label="Collapse sidebar"
              className="h-8 w-8 shrink-0"
            >
              <PanelLeftClose className="h-4 w-4" />
            </Button>
          )}
        </div>

        {collapsed && (
          <div className="flex justify-center border-b border-[var(--border)] py-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleCollapsed}
              aria-label="Expand sidebar"
              className="h-8 w-8"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </Button>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
          {MODULE_GROUPS.map((group) => {
            const mods = visibleModules.filter((m) => m.group === group.id);
            if (mods.length === 0) return null;
            return (
              <div key={group.id} className="space-y-1">
                {!collapsed && (
                  <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    {group.label}
                  </div>
                )}
                {mods.map((mod) => (
                  <NavLink
                    key={mod.id}
                    to={mod.path}
                    end={mod.path === '/'}
                    title={collapsed ? mod.label : undefined}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-medium transition',
                        collapsed && 'justify-center px-0',
                        isActive
                          ? 'bg-[var(--accent)] text-[var(--accent-foreground)] shadow-[var(--shadow-clay-sm)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]',
                      )
                    }
                  >
                    <ModuleIcon name={mod.icon} className="h-4 w-4 shrink-0" />
                    {!collapsed && <span className="truncate">{mod.label}</span>}
                  </NavLink>
                ))}
              </div>
            );
          })}
        </nav>

        <div className="border-t border-[var(--border)] p-2.5">
          <div
            className={cn(
              'clay-raised flex items-center justify-between gap-2 rounded-xl p-2',
              collapsed && 'justify-center',
            )}
          >
            <div className="flex items-center gap-2 min-w-0">
              <UserCircle2 className="h-5 w-5 shrink-0 text-[var(--accent)]" />
              {!collapsed && (
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-[var(--text-primary)]">
                    {session?.fullName ?? 'Not signed in'}
                  </div>
                  <div className="truncate text-[10px] text-[var(--text-secondary)]">
                    {session?.roleName ?? 'Local'}
                  </div>
                </div>
              )}
            </div>
            {!collapsed && session && (
              <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={logout} aria-label="Sign out">
                <LogOut className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="clay-surface flex h-14 shrink-0 items-center justify-between gap-4 border-x-0 border-t-0 px-5">
          <div className="flex items-center gap-3 min-w-0">
            <ModuleIcon
              name={currentModule.icon}
              className="h-4 w-4 shrink-0 text-[var(--accent)]"
            />
            <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
              {currentModule.label}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="clay-inset hidden sm:inline-flex h-8 w-56 items-center justify-between rounded-xl px-3 text-xs text-[var(--text-secondary)] transition hover:text-[var(--text-primary)] cursor-pointer"
              aria-label="Open global search"
            >
              <span className="inline-flex items-center gap-2">
                <Search className="h-3.5 w-3.5" />
                Search modules...
              </span>
              <kbd className="clay-raised rounded px-1.5 py-0.5 text-[10px] font-medium">
                Ctrl+K
              </kbd>
            </button>

            <Button
              variant="secondary"
              size="icon"
              onClick={() => setPaletteOpen(true)}
              className="sm:hidden h-8 w-8"
              aria-label="Open global search"
            >
              <Search className="h-4 w-4" />
            </Button>

            <Badge variant={syncState === 'online' ? 'success' : syncState === 'failed' ? 'danger' : 'neutral'}>
              {syncState === 'online' ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              <span>
                {syncState === 'online' ? 'LAN Synced' : 'Offline'}
                {pendingSyncCount > 0 ? ` (${pendingSyncCount})` : ''}
              </span>
            </Badge>

            <Button
              variant="secondary"
              size="icon"
              onClick={() => setMode(resolvedTheme === 'dark' ? 'light' : 'dark')}
              aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
              className="h-8 w-8"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-5 lg:p-6">
          <div className="mx-auto w-full max-w-[1440px]">
            <Outlet />
          </div>
        </main>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
