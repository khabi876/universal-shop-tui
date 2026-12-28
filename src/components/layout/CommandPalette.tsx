import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Sun, Moon, Monitor, CornerDownLeft } from 'lucide-react';
import { Dialog } from '@/components/ui/Dialog';
import { APP_MODULES } from '@/config/modules';
import { ModuleIcon } from '@/components/layout/ModuleIcon';
import { useTheme } from '@/components/theme/ThemeProvider';
import { cn } from '@/lib/utils';

interface CommandItem {
  id: string;
  label: string;
  description: string;
  group: 'Navigation' | 'Appearance';
  run: () => void;
  icon: React.ReactNode;
}

export function CommandPalette({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const { setMode } = useTheme();
  const [query, setQuery] = React.useState('');
  const [activeIndex, setActiveIndex] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const items = React.useMemo<CommandItem[]>(() => {
    const navItems: CommandItem[] = APP_MODULES.map((mod) => ({
      id: `nav-${mod.id}`,
      label: mod.label,
      description: mod.shortDescription,
      group: 'Navigation',
      icon: <ModuleIcon name={mod.icon} className="h-4 w-4" />,
      run: () => navigate(mod.path),
    }));

    const themeItems: CommandItem[] = [
      {
        id: 'theme-light',
        label: 'Switch to Light Theme',
        description: 'Use soft sage-ivory Claymorphism surfaces',
        group: 'Appearance',
        icon: <Sun className="h-4 w-4" />,
        run: () => setMode('light'),
      },
      {
        id: 'theme-dark',
        label: 'Switch to Dark Theme',
        description: 'Use low-glare charcoal-pine dark surfaces',
        group: 'Appearance',
        icon: <Moon className="h-4 w-4" />,
        run: () => setMode('dark'),
      },
      {
        id: 'theme-system',
        label: 'Use System Theme',
        description: 'Follow the Windows appearance setting',
        group: 'Appearance',
        icon: <Monitor className="h-4 w-4" />,
        run: () => setMode('system'),
      },
    ];

    return [...navItems, ...themeItems];
  }, [navigate, setMode]);

  const filtered = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(needle) ||
        item.description.toLowerCase().includes(needle) ||
        item.group.toLowerCase().includes(needle),
    );
  }, [items, query]);

  React.useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  React.useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const executeItem = (item: CommandItem | undefined) => {
    if (!item) return;
    item.run();
    onClose();
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (filtered.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filtered.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      executeItem(filtered[activeIndex]);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} className="max-w-xl p-0 overflow-hidden">
      <div className="flex items-center gap-2.5 border-b border-[var(--border)] px-4 py-3">
        <Search className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Jump to module or command..."
          className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none"
          aria-label="Global command search"
        />
        <kbd className="clay-raised rounded-md px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
          ESC
        </kbd>
      </div>

      <div className="max-h-80 overflow-y-auto p-2" role="listbox">
        {filtered.length === 0 ? (
          <div className="px-4 py-8 text-center text-sm text-[var(--text-secondary)]">
            No matching modules or commands found.
          </div>
        ) : (
          filtered.map((item, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={active}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => executeItem(item)}
                className={cn(
                  'flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition cursor-pointer',
                  active
                    ? 'bg-[var(--accent)]/12 text-[var(--text-primary)]'
                    : 'text-[var(--text-primary)] hover:bg-[var(--surface-raised)]',
                )}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={cn(
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border)]',
                      active
                        ? 'bg-[var(--accent)] text-[var(--accent-foreground)] border-transparent'
                        : 'bg-[var(--surface-raised)] text-[var(--accent)]',
                    )}
                  >
                    {item.icon}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{item.label}</div>
                    <div className="truncate text-xs text-[var(--text-secondary)]">
                      {item.description}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                    {item.group}
                  </span>
                  {active && <CornerDownLeft className="h-3.5 w-3.5 text-[var(--accent)]" />}
                </div>
              </button>
            );
          })
        )}
      </div>
    </Dialog>
  );
}
