import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessagesSquare, SendHorizontal } from 'lucide-react';
import { callAI } from '../lib/api.js';
import PageHeader from '../components/PageHeader.jsx';
import LearnTabs from '../components/LearnTabs.jsx';

const VERDICT = {
  didukung: ['ok', 'Didukung modul'],
  sebagian: ['mid', 'Sebagian didukung'],
  tidak_didukung: ['low', 'Tidak didukung modul'],
  tidak_ditemukan: ['mid', 'Tidak ada di modul']
};

export default function Tutor() {
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs]);
  const patch = (i, p) => setMsgs((m) => m.map((x, k) => (k === i ? { ...x, ...p } : x)));

  const STARTERS = [
    'Apa itu AI?',
    'Apa beda machine learning dan deep learning?',
    'Bagaimana menulis prompt yang baik?',
    'Apa itu halusinasi AI?'
  ];

  function send(e) {
    e.preventDefault();
    ask(text.trim());
  }

  async function ask(q) {
    if (!q || busy) return;
    const history = msgs.map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text }));
    setMsgs((m) => [...m, { role: 'user', text: q }]);
    setText(''); setBusy(true);
    try {
      const r = await callAI({ mode: 'answer', question: q, history });
      setMsgs((m) => [...m, { role: 'ai', text: r.answer, sources: r.sources, q }]);
    } catch (err) {
      setMsgs((m) => [...m, { role: 'ai', text: err.message, error: true }]);
    }
    setBusy(false);
  }

  async function improve(i) {
    patch(i, { improving: true });
    try {
      const r = await callAI({ mode: 'improve', question: msgs[i].q });
      patch(i, { improving: false, improve: r });
    } catch (err) {
      patch(i, { improving: false, improve: { tip: err.message, improved: '' } });
    }
  }

  async function verify(i) {
    patch(i, { verifying: true });
    try {
      const r = await callAI({ mode: 'verify', answer: msgs[i].text });
      patch(i, { verifying: false, verify: r });
    } catch (err) {
      patch(i, { verifying: false, verify: { verdict: 'tidak_ditemukan', note: err.message, sources: [] } });
    }
  }

  return (
    <>
      <PageHeader icon={MessagesSquare} title="Tutor AI Terpadu" />
      <div className="body chat-body">
        <LearnTabs />
        {!msgs.length && (
          <>
            <p className="muted">Tanyakan apa saja tentang materi modul. Jawaban disertai sumber halaman, dan bisa kamu verifikasi.</p>
            <div className="chips">
              {STARTERS.map((s) => (
                <button key={s} type="button" className="chip" onClick={() => ask(s)}>{s}</button>
              ))}
            </div>
          </>
        )}
        {msgs.map((m, i) =>
          m.role === 'user' ? (
            <div key={i} className="bub user">{m.text}</div>
          ) : (
            <div key={i} className="ai-wrap">
              <div className={'bub ai' + (m.error ? ' err' : '')}>
                <strong>Tutor AI</strong>
                <p>{m.text}</p>
                {!m.error && (
                  <div className="pills">
                    {m.sources?.map((s) => (
                      <Link key={s.label} className="pill" to={`/belajar/modul/${s.module_id}?page=${s.page}`}>Sumber : {s.label}</Link>
                    ))}
                    {!m.sources?.length && <span className="pill">Tanpa sumber modul</span>}
                    {!m.verify && (
                      <button className="pill act" disabled={m.verifying} onClick={() => verify(i)}>
                        {m.verifying ? 'Memeriksa…' : 'Verifikasi Jawaban Ini'}
                      </button>
                    )}
                    {!m.improve && (
                      <button className="pill act" disabled={m.improving} onClick={() => improve(i)}>
                        {m.improving ? 'Menyusun…' : 'Perbaiki Prompt'}
                      </button>
                    )}
                  </div>
                )}
                {m.verify && (
                  <div className={'verify ' + VERDICT[m.verify.verdict]?.[0]}>
                    <strong>{VERDICT[m.verify.verdict]?.[1] ?? m.verify.verdict}</strong>
                    <p>{m.verify.note}</p>
                    {m.verify.sources?.map((s) => (
                      <Link key={s.label} className="pill" to={`/belajar/modul/${s.module_id}?page=${s.page}`}>{s.label}</Link>
                    ))}
                  </div>
                )}
              </div>
              {m.improve && (
                <div className="tip">
                  <strong>Saran prompt lebih baik</strong>
                  <p>{m.improve.tip}</p>
                  {m.improve.improved && (
                    <>
                      <p className="improved">“{m.improve.improved}”</p>
                      <button className="pill act" disabled={busy} onClick={() => ask(m.improve.improved)}>Tanyakan versi ini</button>
                    </>
                  )}
                </div>
              )}
            </div>
          )
        )}
        {busy && <div className="bub ai"><span className="muted">Tutor AI sedang mengetik…</span></div>}
        <div ref={endRef} />
      </div>
      <form className="composer" onSubmit={send}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Ketik pertanyaan…" maxLength={1000} aria-label="Pertanyaan" />
        <button disabled={busy || !text.trim()} aria-label="Kirim"><SendHorizontal size={22} /></button>
      </form>
    </>
  );
}
