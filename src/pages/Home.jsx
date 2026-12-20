import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BookCheck, BrainCircuit, CircleHelp, LayoutGrid, MessagesSquare, Scale, Search, SearchCheck, Star } from 'lucide-react';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../lib/auth.jsx';
import ModuleCover from '../components/ModuleCover.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';
import { DIMENSIONS, averageByDimension } from '../lib/dimensions.js';

const CATS = [
  { label: 'Paham AI', icon: BrainCircuit, to: '/belajar?dim=paham' },
  { label: 'Tutor AI', icon: MessagesSquare, to: '/belajar/tutor' },
  { label: 'Lab Check', icon: SearchCheck, to: '/latih/lab' },
  { label: 'Etika', icon: Scale, to: '/belajar?dim=etika' },
  { label: 'Kuis', icon: CircleHelp, to: '/latih/kuis' },
  { label: 'Modul', icon: BookCheck, to: '/belajar' },
  { label: 'Skor', icon: Star, to: '/profil' },
  { label: 'Lihat Semua', icon: LayoutGrid, to: '/belajar' }
];

export default function Home() {
  const { profile, user } = useAuth();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [popular, setPopular] = useState([]);
  const [recs, setRecs] = useState([]);

  useEffect(() => {
    (async () => {
      const [{ data: mods }, { data: att }, { data: prog }] = await Promise.all([
        supabase.from('modules').select('*').order('number'),
        supabase.from('attempts').select('dimension, score').eq('user_id', user.id),
        supabase.from('module_progress').select('module_id').eq('user_id', user.id)
      ]);
      const all = mods || [];
      const done = new Set((prog || []).map((p) => p.module_id));
      setPopular(all.filter((m) => m.popular).slice(0, 6));
      // Rekomendasi: modul belum selesai, dimulai dari dimensi dengan skor terendah / belum dicoba
      const avg = averageByDimension(att || []);
      const order = DIMENSIONS.map((d) => d.key).sort((a, b) => (avg[a] ?? -1) - (avg[b] ?? -1));
      const rank = (m) => order.indexOf(m.dimension);
      setRecs(all.filter((m) => !done.has(m.id)).sort((a, b) => rank(a) - rank(b) || a.number - b.number).slice(0, 2));
    })();
  }, [user.id]);

  const firstName = (profile?.full_name || 'Pengguna').split(' ')[0];

  return (
    <>
      <div className="hero">
        <div className="hero-top"><ThemeToggle /></div>
        <form className="search" onSubmit={(e) => { e.preventDefault(); nav(`/belajar?q=${encodeURIComponent(q)}`); }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari modul…" aria-label="Cari modul" />
          <button aria-label="Cari"><Search size={22} /></button>
        </form>
        <div className="welcome">
          <div className="avatar">{firstName[0]?.toUpperCase()}</div>
          <div><strong>Selamat datang!</strong><br />{firstName}</div>
        </div>
      </div>

      <section className="sec">
        <h2>Kategori</h2>
        <div className="cats">
          {CATS.map(({ label, icon: Icon, to }) => (
            <Link key={label} to={to} className="cat">
              <span className="cat-ic"><Icon size={34} /></span>
              {label}
            </Link>
          ))}
        </div>
      </section>

      <section className="sec">
        <h2>Modul Populer</h2>
        <div className="pop">
          {popular.map((m) => (
            <Link key={m.id} to={`/belajar/modul/${m.id}`} className="pop-item">
              <ModuleCover mod={m} size="pop" />
              <span className="pop-title">{m.title}</span>
            </Link>
          ))}
          {!popular.length && <p className="muted">Belum ada modul.</p>}
        </div>
      </section>

      <section className="sec">
        <h2>Rekomendasi untuk Kamu</h2>
        <div className="recs">
          {recs.map((m) => (
            <Link key={m.id} to={`/belajar/modul/${m.id}`} className="rec">
              <ModuleCover mod={m} size="lg" />
              <span>{m.title}</span>
              <small>{m.description}</small>
            </Link>
          ))}
          {!recs.length && <p className="muted">Semua modul sudah selesai. Coba latihan di tab Latih.</p>}
        </div>
      </section>
    </>
  );
}
