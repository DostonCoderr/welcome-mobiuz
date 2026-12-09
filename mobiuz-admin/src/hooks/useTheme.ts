
import { useEffect, useState } from 'react';

export type Theme = 'dark' | 'light';

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => {
    return localStorage.getItem('admin_theme') === 'light' ? 'light' : 'dark';
  });

  const [transitionFrom, setTransitionFrom] = useState<Theme | null>(null);
  const [transitionKey, setTransitionKey] = useState(0);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('admin_theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    const previous = theme;
    const next: Theme = theme === 'dark' ? 'light' : 'dark';

    setTransitionFrom(previous);
    setTransitionKey((key) => key + 1);
    setTheme(next);

    window.setTimeout(() => {
      setTransitionFrom(null);
    }, 850);
  };

  return {
    theme,
    toggleTheme,
    transitionFrom,
    transitionKey,
  };
}
