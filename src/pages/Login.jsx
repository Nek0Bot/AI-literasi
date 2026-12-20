import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';

export default function Login() {
  const { session, signIn, signUp } = useAuth();
  const [mode, setMode] = useState('masuk');
  const [f, setF] = useState({ name: '', email: '', password: '', confirm: '', code: '' });
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState('');
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const daftar = mode === 'daftar';

  if (session) return <Navigate to="/" replace />;

  function switchMode(m) {
    setMode(m); setMsg(''); setOk(false);
  }

  async function submit(e) {
    e.preventDefault();
    setMsg(''); setOk(false);
    if (daftar && f.password !== f.confirm) return setMsg('Konfirmasi kata sandi tidak sama.');
    setBusy(true);
    const { data, error } = daftar
      ? await signUp(f.email.trim(), f.password, f.name.trim(), f.code.trim())
      : await signIn(f.email.trim(), f.password);
    setBusy(false);
    if (error) return setMsg(error.message);
    if (daftar && !data.session) {
      setOk(true);
      setMsg('Akun dibuat. Cek email untuk konfirmasi, lalu masuk.');
    }
  }

  return (
    <div className="shell">
      <ThemeToggle className="float" />
      <div className="login">
        <div className="login-top">
          <img src="/icon.svg" alt="" width="84" height="84" />
          <h1>Literasi AI</h1>
          <p>Paham, gunakan, evaluasi, dan beretika dengan AI.</p>
        </div>
        <div className="tabs" role="tablist" aria-label="Masuk atau daftar">
          <button type="button" role="tab" aria-selected={!daftar} className={'tab' + (!daftar ? ' on' : '')} onClick={() => switchMode('masuk')}>Masuk</button>
          <button type="button" role="tab" aria-selected={daftar} className={'tab' + (daftar ? ' on' : '')} onClick={() => switchMode('daftar')}>Buat Akun Baru</button>
        </div>
        <form onSubmit={submit} className="card form">
          {daftar && (
            <label>Nama lengkap
              <input required value={f.name} onChange={set('name')} autoComplete="name" />
            </label>
          )}
          <label>Email
            <input type="email" required value={f.email} onChange={set('email')} autoComplete="email" />
          </label>
          <label>Kata sandi
            <span className="pw">
              <input type={show ? 'text' : 'password'} required minLength={6} value={f.password} onChange={set('password')}
                autoComplete={daftar ? 'new-password' : 'current-password'} />
              <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}>
                {show ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </span>
          </label>
          {daftar && (
            <>
              <label>Ulangi kata sandi
                <input type={show ? 'text' : 'password'} required minLength={6} value={f.confirm} onChange={set('confirm')} autoComplete="new-password" />
              </label>
              <label>Kode kelas (opsional)
                <input value={f.code} onChange={set('code')} placeholder="mis. A1B2C3" />
              </label>
              <p className="muted">Akun disimpan di database, jadi progres dan skormu tersinkron di semua perangkat.</p>
            </>
          )}
          {msg && <p className={ok ? 'msg okmsg' : 'msg'} role="alert">{msg}</p>}
          <button className="btn primary" disabled={busy}>{busy ? 'Memproses…' : daftar ? 'Daftar' : 'Masuk'}</button>
        </form>
      </div>
    </div>
  );
}
