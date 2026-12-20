import { NavLink } from 'react-router-dom';

export default function LearnTabs() {
  return (
    <div className="tabs">
      <NavLink to="/belajar" end className={({ isActive }) => 'tab' + (isActive ? ' on' : '')}>Modul</NavLink>
      <NavLink to="/belajar/tutor" className={({ isActive }) => 'tab' + (isActive ? ' on' : '')}>Tutor AI</NavLink>
    </div>
  );
}
