import { useEffect, useState } from 'react';
import { User } from 'lucide-react';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../lib/auth.jsx';
import { DIMENSIONS, averageByDimension } from '../lib/dimensions.js';
import PageHeader from '../components/PageHeader.jsx';
import ScoreBar from '../components/ScoreBar.jsx';

const STATUS = { menunggu: 'Menunggu tinjauan', disetujui: 'Disetujui', ditolak: 'Ditolak' };

export default function Profil() {
  const { user, profile, signOut, refreshProfile } = useAuth();
  const dosen = profile?.role === 'dosen';
  const [avg, setAvg] = useState({});
  const [decls, setDecls] = useState([]);
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [f, setF] = useState({ task_title: '', tool_used: '', purpose: '' });

  async function load() {
    if (dosen) return;
    const [{ data: a }, { data: d }] = await Promise.all([
      supabase.from('attempts').select('dimension, score').eq('user_id', user.id),
      supabase.from('ai_declarations').select('*').eq('user_id', user.id).order('created_at', { ascending: false })
    ]);
    setAvg(averageByDimension(a || []));
    setDecls(d || []);
  }
  useEffect(() => { load(); }, [dosen]);

  async function join(e) {
    e.preventDefault(); setMsg('');
    const { error } = await supabase.rpc('join_class', { p_code: code });
    if (error) return setMsg(error.message);
    setCode(''); refreshProfile();
  }

  async function declare(e) {
    e.preventDefault(); setMsg('');
    const { error } = await supabase.from('ai_declarations').insert({ ...f, user_id: user.id, class_id: profile.class_id });
    if (error) return setMsg(error.message);
    setF({ task_title: '', tool_used: '', purpose: '' }); load();
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  return (
    <>
      <PageHeader icon={User} title="Profil" />
      <div className="body">
        <div className="card row">
          <div className="avatar lg">{(profile?.full_name || '?')[0].toUpperCase()}</div>
          <div>
            <strong>{profile?.full_name || 'Tanpa nama'}</strong>
            <span className="muted">{user.email}</span>
            <span className="tag">{dosen ? 'Dosen' : 'Mahasiswa'}</span>
          </div>
        </div>

        {!dosen && (
          <>
            <h2>Skor per Dimensi</h2>
            {DIMENSIONS.map((d) => <ScoreBar key={d.key} label={d.label} value={avg[d.key]} />)}

            <h2>Kelas</h2>
            {profile?.class ? (
              <p>Terdaftar di <strong>{profile.class.name}</strong>.</p>
            ) : null}
            <form className="inline" onSubmit={join}>
              <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Masukkan kode kelas" aria-label="Kode kelas" />
              <button className="btn primary" disabled={!code.trim()}>{profile?.class ? 'Pindah' : 'Gabung'}</button>
            </form>

            {profile?.class_id && (
              <>
                <h2>Deklarasi Pemakaian AI</h2>
                <form className="card form" onSubmit={declare}>
                  <label>Judul tugas<input required value={f.task_title} onChange={set('task_title')} /></label>
                  <label>Alat AI yang dipakai<input required value={f.tool_used} onChange={set('tool_used')} placeholder="mis. Claude, ChatGPT" /></label>
                  <label>Dipakai untuk apa<textarea required rows={3} value={f.purpose} onChange={set('purpose')} placeholder="mis. merapikan tata bahasa bagian pendahuluan" /></label>
                  <button className="btn primary">Kirim deklarasi</button>
                </form>
                {decls.map((d) => (
                  <div key={d.id} className="card decl">
                    <strong>{d.task_title}</strong>
                    <span className="muted">{d.tool_used} — {d.purpose}</span>
                    <span className={'tag st-' + d.status}>{STATUS[d.status]}</span>
                  </div>
                ))}
              </>
            )}
            {msg && <p className="msg" role="alert">{msg}</p>}
          </>
        )}

        <button className="btn ghost" onClick={signOut}>Keluar</button>
      </div>
    </>
  );
}
