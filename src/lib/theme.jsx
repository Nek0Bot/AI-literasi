import { createContext, useCallback, useContext, useEffect, useState } from 'react';

const KEY = 'theme'; // 'light' | 'dark' | (kosong = ikuti sistem)
const Ctx = createContext(null);
export const useTheme = () => useContext(Ctx);

const systemDark = () => window.matchMedia('(prefers-color-scheme: dark)').matches;
const read = () => {
  try { return localStorage.getItem(KEY); } catch { return null; }
};

export function ThemeProvider({ children }) {
  const [pref, setPref] = useState(read); // null = sistem
  const [sysDark, setSysDark] = useState(systemDark);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const on = (e) => setSysDark(e.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  const theme = pref === 'dark' || pref === 'light' ? pref : sysDark ? 'dark' : 'light';

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#1b1730' : '#7357f0');
  }, [theme]);

  const toggle = useCallback(() => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setPref(next);
    try { localStorage.setItem(KEY, next); } catch { /* abaikan */ }
  }, [theme]);

  return <Ctx.Provider value={{ theme, toggle }}>{children}</Ctx.Provider>;
}
