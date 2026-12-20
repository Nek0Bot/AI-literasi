import { useEffect, useState } from 'react';
import { Download, LayoutDashboard } from 'lucide-react';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../lib/auth.jsx';
import { DIMENSIONS, scoreTone } from '../lib/dimensions.js';
import PageHeader from '../components/PageHeader.jsx';
import ScoreBar from '../components/ScoreBar.jsx';

const STATUS = { menunggu: 'Menunggu', disetujui: 'Disetujui', ditolak: 'Ditolak' };
const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

export default function Dosen() {
  const { user } = useAuth();
  const [classes, setClasses] = useState(null);
  const [cid, setCid] = useState('');
  const [dash, setDash] = useState(null);
  const [name, setName] = useState('');
  const [err, setErr] = useState('');

  async function loadClasses() {
    const { data } = await supabase.from('classes').select('*').eq('lecturer_id', user.id).order('created_at');
    setClasses(data || []);
    if (data?.length && !cid) setCid(data[0].id);
  }
  useEffect(() => { loadClasses(); }, []);

  async function loadDash() {
    if (!cid) return setDash(null);
    const { data, error } = await supabase.rpc('class_dashboard', { p_class: cid });
    if (error) return setErr(error.message);
    setDash(data);
  }
  useEffect(() => { loadDash(); }, [cid]);

  async function createClass(e) {
    e.preventDefault(); setErr('');
    const { data, error } = await supabase.from('classes').insert({ name: name.trim(), lecturer_id: user.id }).select().single();
    if (error) return setErr(error.message);
    setName(''); setCid(data.id); loadClasses();
  }

  async function review(id, status) {
    const { error } = await supabase.rpc('review_declaration', { p_id: id, p_status: status });
    if (error) return setErr(error.message);
    loadDash();
  }

  function download() {
    const cls = classes.find((c) => c.id === cid);
    const lines = [
      ['Kelas', cls.name], ['Mahasiswa', dash.students], ['Modul selesai (%)', dash.completion], ['Rata-rata skor', dash.avg_score],
      ...DIMENSIONS.map((d) => [`Skor ${d.label}`, dash.dims[d.key] ?? '']),
      [], ['Nama', 'Modul selesai', 'Rata-rata skor'],
      ...dash.roster.map((r) => [r.name, r.modules_done, r.avg_score]),
      [], ['Mahasiswa', 'Tugas', 'Alat AI', 'Tujuan', 'Status'],
      ...dash.declarations.map((d) => [d.student, d.task_title, d.tool_used, d.purpose, d.status])
    ].map((r) => r.map(csvCell).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob(['\ufeff' + lines], { type: 'text/csv;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `laporan-${cls.name.replace(/\s+/g, '-')}.csv` });
    a.click(); URL.revokeObjectURL(url);
  }

  if (!classes) return <><PageHeader icon={LayoutDashboard} title="Dasbor Dosen" /><div className="body muted">Memuat…</div></>;
  const cls = classes.find((c) => c.id === cid);
  const pending = dash?.declarations.filter((d) => d.status === 'menunggu').length ?? 0;

  return (
    <>
      <PageHeader icon={LayoutDashboard} title="Dasbor Dosen" />
      <div className="body">
        {err && <p className="msg" role="alert">{err}</p>}
        {classes.length > 0 && (
          <div className="row between">
            <label className="grow">Kelas
              <select value={cid} onChange={(e) => setCid(e.target.value)}>
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            {cls && <span className="tag">Kode kelas: <b>{cls.code}</b></span>}
          </div>
        )}

        {dash && (
          <>
            <div className="stats">
              <div className="stat"><b>{dash.students}</b>Mahasiswa</div>
              <div className={'stat ' + scoreTone(dash.completion)}><b>{dash.completion}%</b>Modul selesai</div>
              <div className={'stat ' + scoreTone(dash.avg_score)}><b>{dash.avg_score}</b>Rata-rata skor</div>
            </div>

            <h2>Rata-rata Skor per Dimensi</h2>
            {DIMENSIONS.map((d) => <ScoreBar key={d.key} label={d.label} value={dash.dims[d.key]} />)}
            <p className="muted legend">Hijau ≥ 70 · Oranye 50–69 · Merah &lt; 50</p>

            <h2>Log Deklarasi AI</h2>
            <p>{dash.declarations.length} tugas menyertakan deklarasi. {pending} menunggu tinjauan dosen.</p>
            {dash.declarations.map((d) => (
              <div key={d.id} className="card decl">
                <strong>{d.task_title}</strong>
                <span className="muted">{d.student} · {d.tool_used}</span>
                <span>{d.purpose}</span>
                {d.status === 'menunggu' ? (
                  <div className="row">
                    <button className="btn primary sm" onClick={() => review(d.id, 'disetujui')}>Setujui</button>
                    <button className="btn ghost sm" onClick={() => review(d.id, 'ditolak')}>Tolak</button>
                  </div>
                ) : <span className={'tag st-' + d.status}>{STATUS[d.status]}</span>}
              </div>
            ))}

            <button className="btn accent" onClick={download}><Download size={20} /> Unduh Laporan (CSV)</button>
          </>
        )}

        <h2>{classes.length ? 'Buat kelas baru' : 'Buat kelas pertama'}</h2>
        <form className="inline" onSubmit={createClass}>
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="mis. Pengantar E-Education" aria-label="Nama kelas" />
          <button className="btn primary">Buat</button>
        </form>
        {!classes.length && <p className="muted">Setelah kelas dibuat, bagikan kode kelas ke mahasiswa agar mereka bisa bergabung.</p>}
      </div>
    </>
  );
}
