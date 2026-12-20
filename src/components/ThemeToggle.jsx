import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../lib/theme.jsx';

export default function ThemeToggle({ className = '' }) {
  const { theme, toggle } = useTheme();
  const dark = theme === 'dark';
  return (
    <button type="button" className={'icon-btn theme-btn ' + className} onClick={toggle}
      aria-label={dark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'} title={dark ? 'Mode terang' : 'Mode gelap'}>
      {dark ? <Sun size={20} /> : <Moon size={20} />}
    </button>
  );
}
