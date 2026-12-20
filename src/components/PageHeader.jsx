import { useNavigate } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import ThemeToggle from './ThemeToggle.jsx';

export default function PageHeader({ icon: Icon, title, back }) {
  const nav = useNavigate();
  return (
    <header className="phead">
      {back && (
        <button className="icon-btn" onClick={() => nav(back === true ? -1 : back)} aria-label="Kembali">
          <ChevronLeft size={26} />
        </button>
      )}
      {Icon && <Icon size={34} />}
      <h1>{title}</h1>
      <ThemeToggle />
    </header>
  );
}
