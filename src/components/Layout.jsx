import { NavLink, Outlet } from 'react-router-dom';
import { ClipboardCheck, Home, LayoutDashboard, Pencil, User } from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';

const STUDENT = [
  { to: '/', icon: Home, label: 'Home', end: true },
  { to: '/belajar', icon: Pencil, label: 'Belajar' },
  { to: '/latih', icon: ClipboardCheck, label: 'Latih' },
  { to: '/profil', icon: User, label: 'Profil' }
];
const LECTURER = [
  { to: '/dosen', icon: LayoutDashboard, label: 'Dasbor' },
  { to: '/profil', icon: User, label: 'Profil' }
];

export default function Layout() {
  const { profile } = useAuth();
  const dosen = profile?.role === 'dosen';
  const items = dosen ? LECTURER : STUDENT;
  return (
    <div className={'shell' + (dosen ? ' wide' : '')}>
      <main className="main">
        <Outlet />
      </main>
      <nav className="nav" aria-label="Navigasi utama">
        {items.map(({ to, icon: Icon, label, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => 'nav-item' + (isActive ? ' active' : '')}>
            <Icon size={26} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
