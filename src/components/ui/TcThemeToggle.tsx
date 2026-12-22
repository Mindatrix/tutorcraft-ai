'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { Moon, Sun } from 'lucide-react';
import { TcIconButton } from './TcIconButton';
import { isTheme, otherTheme, saveTheme, type TcTheme } from './tcTheme';

// Light/dark switch (DESIGN bản 2): a 44 × 44 icon button. The theme lives on <html data-theme>,
// set before the first paint by the script in app/layout.tsx; this button flips it and saves the
// choice (a blocked localStorage only means it is not remembered).

export const THEME_TOGGLE_LABEL = 'Đổi giao diện sáng/tối';

function readTheme(): TcTheme {
  const v = document.documentElement.getAttribute('data-theme');
  return isTheme(v) ? v : 'light';
}

function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}

export function TcThemeToggle({ className }: { className?: string }) {
  // The server (and hydration) draws the light icon; the real theme follows right after.
  const theme = useSyncExternalStore(subscribe, readTheme, () => 'light' as TcTheme);
  const flip = useCallback(() => {
    const next = otherTheme(readTheme());
    document.documentElement.setAttribute('data-theme', next);
    let storage: Storage | null = null;
    try {
      storage = window.localStorage;
    } catch {
      storage = null;
    }
    saveTheme(storage, next);
  }, []);

  return (
    <TcIconButton
      aria-label={THEME_TOGGLE_LABEL}
      title={THEME_TOGGLE_LABEL}
      icon={theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
      onClick={flip}
      className={className}
    />
  );
}
