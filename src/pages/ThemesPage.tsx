import { Sun, Moon, Monitor, Check } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { useTheme, type ThemeMode } from '@/components/theme/ThemeProvider';
import { cn } from '@/lib/utils';

const THEME_OPTIONS: Array<{
  mode: ThemeMode;
  title: string;
  description: string;
  icon: typeof Sun;
}> = [
  {
    mode: 'light',
    title: 'Light',
    description: 'Soft sage-ivory Claymorphism surfaces (#EEF0EB / #F7F8F4) with deep forest accent.',
    icon: Sun,
  },
  {
    mode: 'dark',
    title: 'Dark',
    description: 'Low-glare charcoal-pine surfaces (#171B19 / #202622) with mint accent.',
    icon: Moon,
  },
  {
    mode: 'system',
    title: 'System',
    description: 'Automatically follows your Windows light or dark appearance preference.',
    icon: Monitor,
  },
];

export function ThemesPage() {
  const { mode, resolvedTheme, setMode } = useTheme();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text-primary)]">Themes</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Restrained Claymorphism design system with persistent light, dark, and system modes.
          </p>
        </div>
        <Badge variant="accent">Active: {resolvedTheme}</Badge>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {THEME_OPTIONS.map((option) => {
          const Icon = option.icon;
          const active = mode === option.mode;
          return (
            <button
              key={option.mode}
              type="button"
              onClick={() => setMode(option.mode)}
              className={cn(
                'clay-surface rounded-2xl p-5 text-left transition cursor-pointer hover:bg-[var(--surface-raised)]',
                active && 'ring-2 ring-[var(--accent)]',
              )}
              aria-pressed={active}
            >
              <div className="mb-3 flex items-center justify-between">
                <div className="clay-raised flex h-10 w-10 items-center justify-center rounded-xl text-[var(--accent)]">
                  <Icon className="h-5 w-5" />
                </div>
                {active && (
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-foreground)]">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                )}
              </div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                {option.title}
              </h2>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {option.description}
              </p>
            </button>
          );
        })}
      </div>

      <Card className="p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Active Surface Tokens
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Preview of the current theme variables applied across all modules.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: 'Background', cssVar: '--bg', hex: resolvedTheme === 'dark' ? '#171B19' : '#EEF0EB' },
            { label: 'Surface', cssVar: '--surface', hex: resolvedTheme === 'dark' ? '#202622' : '#F7F8F4' },
            { label: 'Raised', cssVar: '--surface-raised', hex: resolvedTheme === 'dark' ? '#252D28' : '#F9FAF6' },
            { label: 'Accent', cssVar: '--accent', hex: resolvedTheme === 'dark' ? '#72C99A' : '#267A52' },
          ].map((swatch) => (
            <div key={swatch.label} className="clay-raised rounded-xl p-3 space-y-2">
              <div
                className="h-8 w-full rounded-lg border border-[var(--border)]"
                style={{ backgroundColor: `var(${swatch.cssVar})` }}
              />
              <div>
                <div className="text-xs font-medium text-[var(--text-primary)]">{swatch.label}</div>
                <div className="text-[11px] font-mono text-[var(--text-secondary)]">{swatch.hex}</div>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
