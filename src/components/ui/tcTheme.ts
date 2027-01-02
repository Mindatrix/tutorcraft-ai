// Light/dark theme of the token pages (DESIGN bản 2, 22/12/2026). The choice is kept in
// localStorage under THEME_STORAGE_KEY; with none saved, the device setting decides. The same
// rule runs before the first paint as THEME_INIT_SCRIPT (inlined in app/layout.tsx), so there is
// no flash of the other theme.

export type TcTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'tc-theme';

export function isTheme(value: unknown): value is TcTheme {
  return value === 'light' || value === 'dark';
}

/** Saved choice first, else the device preference. */
export function resolveTheme(saved: unknown, prefersDark: boolean): TcTheme {
  return isTheme(saved) ? saved : prefersDark ? 'dark' : 'light';
}

export function otherTheme(theme: TcTheme): TcTheme {
  return theme === 'dark' ? 'light' : 'dark';
}

/** Kept word for word in app/layout.tsx (tests/tc-theme.test.ts checks they match). */
export const THEME_INIT_SCRIPT =
  '(function(){try{var t=localStorage.getItem("tc-theme");if(t!=="light"&&t!=="dark")t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.setAttribute("data-theme",t)}catch(e){}})()';

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function readSavedTheme(storage: StorageLike | null | undefined): TcTheme | null {
  try {
    const v = storage?.getItem(THEME_STORAGE_KEY);
    return isTheme(v) ? v : null;
  } catch {
    return null;
  }
}

/** False when storage is blocked (private mode); the page still switches. */
export function saveTheme(storage: StorageLike | null | undefined, theme: TcTheme): boolean {
  try {
    if (!storage) return false;
    storage.setItem(THEME_STORAGE_KEY, theme);
    return true;
  } catch {
    return false;
  }
}
