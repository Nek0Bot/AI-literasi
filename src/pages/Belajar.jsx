import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Pencil } from 'lucide-react';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../lib/auth.jsx';
import { DIMENSIONS, dimLabel } from '../lib/dimensions.js';
import ModuleCover from '../components/ModuleCover.jsx';
import PageHeader from '../components/PageHeader.jsx';
import LearnTabs from '../components/LearnTabs.jsx';

export default function Belajar() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const dim = params.get('dim') || '';
  const q = (params.get('q') || '').toLowerCase();
  const [mods, setMods] = useState(null);
  const [done, setDone] = useState(new Set());

  useEffect(() => {
    (async () => {
      const [{ data: m }, { data: p }] = await Promise.all([
        supabase.from('modules').select('*').order('number'),
        supabase.from('module_progress').select('module_id').eq('user_id', user.id)
      ]);
      setMods(m || []);
      setDone(new Set((p || []).map((x) => x.module_id)));
    })();
  }, [user.id]);

  const list = (mods || []).filter(
    (m) => (!dim || m.dimension === dim) && (!q || (m.title + ' ' + m.description).toLowerCase().includes(q))
  );
  const pick = (k) => { const n = new URLSearchParams(params); k ? n.set('dim', k) : n.delete('dim'); setParams(n); };

  return (
    <>
      <PageHeader icon={Pencil} title="Belajar" />
      <div className="body">
        <LearnTabs />
        <div className="chips">
          <button className={'chip' + (!dim ? ' on' : '')} onClick={() => pick('')}>Semua</button>
          {DIMENSIONS.map((d) => (
            <button key={d.key} className={'chip' + (dim === d.key ? ' on' : '')} onClick={() => pick(d.key)}>{d.label}</button>
          ))}
        </div>
        {q && <p className="muted">Hasil untuk “{params.get('q')}”</p>}
        {mods === null && <p className="muted">Memuat…</p>}
        {mods && !list.length && <p className="muted">Tidak ada modul yang cocok.</p>}
        {list.map((m) => (
          <Link key={m.id} to={`/belajar/modul/${m.id}`} className="card mod">
            <ModuleCover mod={m} size="sm" />
            <div className="mod-body">
              <strong>{m.title}</strong>
              <span className="muted">{m.description}</span>
              <span className="tag">Modul {m.number} · {dimLabel(m.dimension)}</span>
            </div>
            {done.has(m.id) && <CheckCircle2 className="ok" size={24} aria-label="Selesai" />}
          </Link>
        ))}
      </div>
    </>
  );
}
