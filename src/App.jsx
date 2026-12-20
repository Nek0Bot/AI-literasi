import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './lib/auth.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Home from './pages/Home.jsx';
import Belajar from './pages/Belajar.jsx';
import ModulDetail from './pages/ModulDetail.jsx';
import Tutor from './pages/Tutor.jsx';
import Latih from './pages/Latih.jsx';
import Kuis from './pages/Kuis.jsx';
import Lab from './pages/Lab.jsx';
import Profil from './pages/Profil.jsx';
import Dosen from './pages/Dosen.jsx';

function Guard({ role }) {
  const { session, profile, ready } = useAuth();
  if (!ready) return <div className="splash">Memuat…</div>;
  if (!session) return <Navigate to="/login" replace />;
  if (role && profile?.role !== role) return <Navigate to="/" replace />;
  return <Layout />;
}

function Index() {
  const { profile } = useAuth();
  return profile?.role === 'dosen' ? <Navigate to="/dosen" replace /> : <Home />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Guard />}>
        <Route index element={<Index />} />
        <Route path="belajar" element={<Belajar />} />
        <Route path="belajar/tutor" element={<Tutor />} />
        <Route path="belajar/modul/:id" element={<ModulDetail />} />
        <Route path="latih" element={<Latih />} />
        <Route path="latih/kuis" element={<Kuis />} />
        <Route path="latih/lab" element={<Lab />} />
        <Route path="profil" element={<Profil />} />
      </Route>
      <Route element={<Guard role="dosen" />}>
        <Route path="dosen" element={<Dosen />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
