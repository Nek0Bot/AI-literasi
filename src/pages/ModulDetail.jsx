import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { BookOpen } from 'lucide-react';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../lib/auth.jsx';
import ModuleCover from '../components/ModuleCover.jsx';
import PageHeader from '../components/PageHeader.jsx';

export default function ModulDetail() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const target = params.get('page');
  const { user } = useAuth();
  const [mod, setMod] = useState(null);
  const [chunks, setChunks] = useState([]);
  const [done, setDone] = useState(false);
  const targetRef = useRef(null);

  useEffect(() => {
    (async () => {
      const [{ data: m }, { data: c }, { data: p }] = await Promise.all([
        supabase.from('modules').select('*').eq('id', id).maybeSingle(),
        supabase.from('module_chunks').select('id, page, content').eq('module_id', id).order('page'),
        supabase.from('module_progress').select('module_id').eq('user_id', user.id).eq('module_id', id).maybeSingle()
      ]);
      setMod(m); setChunks(c || []); setDone(!!p);
    })();
  }, [id, user.id]);

  useEffect(() => { targetRef.current?.scrollIntoView({ block: 'center' }); }, [chunks]);

  async function toggle() {
    if (done) await supabase.from('module_progress').delete().eq('user_id', user.id).eq('module_id', id);
    else await supabase.from('module_progress').upsert({ user_id: user.id, module_id: Number(id) });
    setDone(!done);
  }

  if (!mod) return <><PageHeader icon={BookOpen} title="Modul" back="/belajar" /><div className="body muted">Memuat…</div></>;

  return (
    <>
      <PageHeader icon={BookOpen} title={`Modul ${mod.number}`} back="/belajar" />
      <div className="body">
        <div className="mod-hero">
          <ModuleCover mod={mod} size="lg" />
          <div>
            <h2 className="mod-title">{mod.title}</h2>
            <span className="muted">{mod.description}</span>
          </div>
        </div>
        {!chunks.length && <p className="card muted">Isi modul ini sedang disiapkan.</p>}
        {chunks.map((c) => (
          <article key={c.id} ref={String(c.page) === target ? targetRef : null}
            className={'card page' + (String(c.page) === target ? ' hl' : '')}>
            <span className="tag">Halaman {c.page}</span>
            <p>{c.content}</p>
          </article>
        ))}
        <button className={'btn ' + (done ? 'ghost' : 'primary')} onClick={toggle}>
          {done ? 'Batalkan tanda selesai' : 'Tandai selesai'}
        </button>
      </div>
    </>
  );
}
