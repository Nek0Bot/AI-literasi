import { useEffect, useMemo, useState } from 'react';
import { SearchCheck } from 'lucide-react';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../lib/auth.jsx';
import { scoreTone, shuffle } from '../lib/dimensions.js';
import PageHeader from '../components/PageHeader.jsx';

const TYPES = [
  { key: 'halusinasi', label: 'Halusinasi fakta' },
  { key: 'bias', label: 'Bias/generalisasi' },
  { key: 'tanpa_sumber', label: 'Sumber tidak ada' }
];
const typeLabel = (k) => TYPES.find((t) => t.key === k)?.label ?? k;
const norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const errsOf = (it) => {
  const e = it?.errors;
  if (Array.isArray(e)) return e;
  try { return JSON.parse(e) || []; } catch { return []; }
};
// Posisi kata (indeks) dari sebuah frasa di dalam kalimat
function locate(words, phrase) {
  const pw = phrase.split(/\s+/).map(norm).filter(Boolean);
  const nw = words.map(norm);
  for (let i = 0; i + pw.length <= nw.length; i++) {
    if (pw.every((w, j) => nw[i + j] === w)) return pw.map((_, j) => i + j);
  }
  return [];
}

export default function Lab() {
  const { user } = useAuth();
  const [items, setItems] = useState(null);
  const [n, setN] = useState(0);
  const [slots, setSlots] = useState([]);
  const [active, setActive] = useState(0);
  const [result, setResult] = useState(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    supabase.from('lab_items').select('*').then(({ data }) => setItems(shuffle(data || [])));
  }, []);

  const item = items?.[n];
  const errors = useMemo(() => errsOf(item), [item]);
  const words = useMemo(() => (item ? item.statement.split(/\s+/).filter(Boolean) : []), [item]);
  useEffect(() => {
    if (item) { setSlots(errors.map(() => ({ sel: [], type: null }))); setActive(0); setResult(null); }
  }, [item, errors, round]);

  function toggleWord(k) {
    if (result) return;
    setSlots((s) => s.map((slot, idx) => {
      if (idx !== active) return { ...slot, sel: slot.sel.filter((x) => x !== k) };
      return { ...slot, sel: slot.sel.includes(k) ? slot.sel.filter((x) => x !== k) : [...slot.sel, k] };
    }));
  }
  const setType = (t) => !result && setSlots((s) => s.map((slot, idx) => (idx === active ? { ...slot, type: t } : slot)));

  async function check() {
    const errs = errors;
    const used = new Set();
    let points = 0;
    const found = {};
    slots.forEach((slot) => {
      const sel = slot.sel.map((k) => norm(words[k]));
      let best = -1, bestOv = 0;
      errs.forEach((e, ei) => {
        if (used.has(ei)) return;
        const pt = e.phrase.split(/\s+/).map(norm);
        const ov = pt.filter((w) => sel.includes(w)).length / pt.length;
        if (ov > bestOv && sel.length <= pt.length * 2) { bestOv = ov; best = ei; }
      });
      if (best >= 0 && bestOv >= 0.5) {
        used.add(best);
        const typeOk = slot.type === errs[best].type;
        points += 0.5 + (typeOk ? 0.5 : 0);
        found[best] = typeOk ? 'full' : 'loc';
      }
    });
    const score = errs.length ? Math.round((100 * points) / errs.length) : 0;
    setResult({ score, found });
    const { error } = await supabase.from('attempts').insert({ user_id: user.id, kind: 'lab', dimension: 'evaluasi', score, ref: String(item.id) });
    if (error) await supabase.from('attempts').insert({ user_id: user.id, kind: 'lab', dimension: 'evaluasi', score });
  }

  const nextItem = () => { setN((n + 1) % items.length); setRound((r) => r + 1); };

  // Setelah diperiksa: tandai kata yang memang salah (hijau = ditemukan, putus-putus = terlewat)
  const mark = {};
  if (result) errors.forEach((e, ei) => locate(words, e.phrase).forEach((k) => { mark[k] = result.found[ei] ? 'hit' : 'miss'; }));

  if (!items) return <><PageHeader icon={SearchCheck} title="Lab Cek Fakta" back="/latih" /><div className="body muted">Memuat…</div></>;
  if (!item) return <><PageHeader icon={SearchCheck} title="Lab Cek Fakta" back="/latih" /><div className="body muted">Belum ada soal.</div></>;

  // Cukup satu jawaban terisi untuk memeriksa; kotak yang kosong dihitung terlewat
  const ready = slots.some((s) => s.sel.length);

  return (
    <>
      <PageHeader icon={SearchCheck} title="Lab Cek Fakta" back="/latih" />
      <div className="body">
        <h2 className="center">Temukan Kesalahan pada Jawaban AI</h2>
        <div className="lab-box">
          <p className="lab-text">
            {words.map((w, k) => {
              const owner = slots.findIndex((s) => s.sel.includes(k));
              return (
                <button key={k} type="button" className={'word' + (owner >= 0 ? ` s${owner % 3}` : '') + (mark[k] ? ` ${mark[k]}` : '')} onClick={() => toggleWord(k)}>{w}</button>
              );
            })}
          </p>
          <div className="slots">
            {slots.map((s, idx) => (
              <button key={idx} className={'slot' + (idx === active ? ' on' : '') + (s.sel.length ? ' filled' : '')} onClick={() => setActive(idx)}>
                Salah #{idx + 1}
              </button>
            ))}
          </div>
        </div>
        <p className="muted">Ada {errors.length} kesalahan. Pilih “Salah #…”, ketuk kata yang keliru, lalu tentukan jenis masalahnya.</p>

        <h3>Jenis Masalah{slots.length > 1 ? ` untuk Salah #${active + 1}` : ''} :</h3>
        {TYPES.map((t) => (
          <button key={t.key} className={'opt' + (slots[active]?.type === t.key ? ' picked' : '')} onClick={() => setType(t.key)}>{t.label}</button>
        ))}
        {!result && (
          <>
            <button className="btn accent" disabled={!ready} onClick={check}>Periksa Jawaban</button>
            <p className="muted center">Tidak perlu menemukan semua kesalahan. Yang belum diisi dihitung terlewat; jenis masalah yang kosong tidak mendapat poin tambahan.</p>
          </>
        )}

        {result && (
          <>
            <div className={'big-score ' + scoreTone(result.score)}>{result.score}</div>
            {errors.map((e, ei) => (
              <div key={ei} className={'tip ' + (result.found[ei] === 'full' ? 'okbox' : '')}>
                <strong>
                  {result.found[ei] === 'full' ? 'Tepat' : result.found[ei] === 'loc' ? 'Kata benar, jenis keliru' : 'Terlewat'}
                  : “{e.phrase}” — {typeLabel(e.type)}
                </strong>
                <p>{e.explanation}</p>
              </div>
            ))}
            <button className="btn primary" onClick={nextItem}>Soal berikutnya</button>
          </>
        )}
      </div>
    </>
  );
}
