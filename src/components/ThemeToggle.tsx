import { useTheme } from '../theme';

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme } = useTheme();

  return (
    <div
      className="flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--panel)] p-1"
      role="group"
      aria-label="Color theme"
    >
      <button
        type="button"
        onClick={() => setTheme('light')}
        className={`rounded-md px-2.5 py-1.5 text-[12px] font-semibold ${
          theme === 'light' ? 'bg-[var(--accent)] text-black' : 'text-[var(--muted)]'
        }`}
        aria-pressed={theme === 'light'}
      >
        {compact ? 'Light' : 'Light theme'}
      </button>
      <button
        type="button"
        onClick={() => setTheme('dark')}
        className={`rounded-md px-2.5 py-1.5 text-[12px] font-semibold ${
          theme === 'dark' ? 'bg-[var(--accent)] text-black' : 'text-[var(--muted)]'
        }`}
        aria-pressed={theme === 'dark'}
      >
        {compact ? 'Dark' : 'Dark theme'}
      </button>
    </div>
  );
}
