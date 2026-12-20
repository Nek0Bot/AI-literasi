import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CircleHelp } from 'lucide-react';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../lib/auth.jsx';
import { DIMENSIONS, dimLabel, scoreTone, shuffle } from '../lib/dimensions.js';
import PageHeader from '../components/PageHeader.jsx';
import ScoreBar from '../components/ScoreBar.jsx';

const KINDS = [{ key: 'campuran', label: 'Campuran' }, ...DIMENSIONS];
const LEVELS = [
  { key: 'mudah', label: 'Mudah', n: 5, hint: '5 soal · konsep dasar' },
  { key: 'sedang', label: 'Sedang', n: 10, hint: '10 soal · penerapan' },
  { key: 'sulit', label: 'Sulit', n: 15, hint: '15 soal · analisis dan kasus' }
];
const RANK = { mudah: 0, sedang: 1, sulit: 2 };

const parseOptions = (o) => {
  if (Array.isArray(o)) return o;
  try { return JSON.parse(o); } catch { return []; }
};

// Pilih n soal: yang tingkatnya paling dekat dengan pilihan dulu; untuk "Campuran" digilir antar dimensi.
function pickQuestions(bank, kind, level, n) {
  const target = RANK[level];
  const pool = bank.filter((q) => kind === 'campuran' || q.dimension === kind);
  const groups = {};
  shuffle(pool)
    .sort((a, b) => Math.abs(RANK[a.difficulty || 'sedang'] - target) - Math.abs(RANK[b.difficulty || 'sedang'] - target))
    .forEach((q) => (groups[q.dimension] ||= []).push(q));
  const lists = shuffle(Object.values(groups));
  const out = [];
  while (out.length < n && lists.some((l) => l.length)) {
    for (const l of lists) if (l.length && out.length < n) out.push(l.shift());
  }
  // Acak urutan soal, dan acak posisi pilihan supaya jawaban benar tidak selalu di A/B.
  return shuffle(out).map((q) => ({
    ...q,
    opts: shuffle(parseOptions(q.options).map((text, idx) => ({ text, idx })))
  }));
}

export default function Kuis() {
  const { user } = useAuth();
  const [bank, setBank] = useState(null);
  const [cfg, setCfg] = useState({ kind: 'campuran', level: 'sedang' });
  const [qs, setQs] = useState(null);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState(null);
  const [results, setResults] = useState([]);
  const [final, setFinal] = useState(null);

  useEffect(() => {
    supabase.from('quiz_questions').select('*').then(({ data }) => setBank(data || []));
  }, []);

  const level = LEVELS.find((l) => l.key === cfg.level);
  const available = bank ? bank.filter((q) => cfg.kind === 'campuran' || q.dimension === cfg.kind).length : 0;

  function start() {
    setQs(pickQuestions(bank, cfg.kind, cfg.level, level.n));
    setI(0); setPicked(null); setResults([]); setFinal(null);
  }
  const reset = () => { setQs(null); setFinal(null); };

  function answer(k) {
    if (picked !== null) return;
    const q = qs[i];
    setPicked(k);
    setResults((r) => [...r, { dimension: q.dimension, correct: q.opts[k].idx === Number(q.answer) }]);
  }

  async function next() {
    if (i + 1 < qs.length) { setI(i + 1); setPicked(null); return; }
    const by = {};
    results.forEach((r) => { (by[r.dimension] ||= []).push(r.correct); });
    const rows = Object.entries(by).map(([dimension, v]) => ({
      user_id: user.id, kind: 'kuis', dimension, score: Math.round((100 * v.filter(Boolean).length) / v.length)
    }));
    await supabase.from('attempts').insert(rows);
    const right = results.filter((r) => r.correct).length;
    setFinal({ rows, right, count: results.length, total: Math.round((100 * right) / results.length) });
  }

  const head = <PageHeader icon={CircleHelp} title="Kuis" back="/latih" />;
  if (!bank) return <>{head}<div className="body muted">Memuat…</div></>;

  // Layar pengaturan
  if (!qs) {
    return (
      <>
        {head}
        <div className="body">
          <h2>Jenis Kuis</h2>
          <div className="chips">
            {KINDS.map((k) => (
              <button key={k.key} className={'chip' + (cfg.kind === k.key ? ' on' : '')} onClick={() => setCfg({ ...cfg, kind: k.key })}>{k.label}</button>
            ))}
          </div>
          <h2>Tingkat Kesulitan</h2>
          {LEVELS.map((l) => (
            <button key={l.key} className={'opt level' + (cfg.level === l.key ? ' picked' : '')} onClick={() => setCfg({ ...cfg, level: l.key })}>
              <strong>{l.label}</strong>
              <small>{l.hint}</small>
            </button>
          ))}
          {available > 0 && available < level.n && (
            <p className="muted">Soal untuk jenis ini baru {available}, jadi kuis akan berisi {available} soal.</p>
          )}
          {available === 0 && <p className="muted">Belum ada soal untuk jenis ini.</p>}
          <button className="btn primary" disabled={!available} onClick={start}>Mulai Kuis</button>
        </div>
      </>
    );
  }

  if (final) {
    return (
      <>
        <PageHeader icon={CircleHelp} title="Hasil Kuis" />
        <div className="body">
          <div className={'big-score ' + scoreTone(final.total)}>{final.total}</div>
          <p className="center muted">{final.right} dari {final.count} soal benar · {KINDS.find((k) => k.key === cfg.kind).label} · {level.label}</p>
          {final.rows.map((r) => <ScoreBar key={r.dimension} label={dimLabel(r.dimension)} value={r.score} />)}
          <button className="btn primary" onClick={start}>Ulangi dengan soal lain</button>
          <button className="btn ghost" onClick={reset}>Ubah jenis / kesulitan</button>
          <Link className="btn ghost" to="/latih">Kembali</Link>
        </div>
      </>
    );
  }

  const q = qs[i];
  const correctPos = q.opts.findIndex((o) => o.idx === Number(q.answer));
  return (
    <>
      {head}
      <div className="body">
        <p className="muted">Soal {i + 1} dari {qs.length} · {dimLabel(q.dimension)}</p>
        <div className="progress" aria-hidden="true"><div style={{ width: `${(i / qs.length) * 100}%` }} /></div>
        <h2 className="q">{q.question}</h2>
        {q.opts.map((o, k) => {
          const state = picked === null ? '' : k === correctPos ? ' right' : k === picked ? ' wrong' : '';
          return <button key={k} className={'opt' + state} onClick={() => answer(k)} disabled={picked !== null}>{o.text}</button>;
        })}
        {picked !== null && (
          <>
            <div className="tip"><strong>{picked === correctPos ? 'Benar.' : 'Belum tepat.'}</strong><p>{q.explanation}</p></div>
            <button className="btn primary" onClick={next}>{i + 1 < qs.length ? 'Soal berikutnya' : 'Lihat hasil'}</button>
          </>
        )}
      </div>
    </>
  );
}
