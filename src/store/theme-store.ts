import { create } from 'zustand';

type Theme = 'dark' | 'light';

interface ThemeState {
  theme: Theme;
  toggle: () => void;
}

function applyTheme(theme: Theme) {
  if (theme === 'dark') {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
}

let initial: Theme = 'dark';
try {
  if (localStorage.getItem('pqc-theme') === 'light') initial = 'light';
} catch {
  // Storage is optional in restricted browsing contexts.
}
applyTheme(initial);

export const useThemeStore = create<ThemeState>()((set) => ({
  theme: initial,
  toggle: () =>
    set((state) => {
      const next: Theme = state.theme === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem('pqc-theme', next);
      } catch {
        // Keep the selection for this tab when storage is blocked or full.
      }
      applyTheme(next);
      return { theme: next };
    }),
}));
