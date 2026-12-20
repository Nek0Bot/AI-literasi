import { Link } from 'react-router-dom';
import { CircleHelp, ClipboardCheck, SearchCheck } from 'lucide-react';
import PageHeader from '../components/PageHeader.jsx';

export default function Latih() {
  return (
    <>
      <PageHeader icon={ClipboardCheck} title="Latih" />
      <div className="body">
        <Link to="/latih/lab" className="card big">
          <SearchCheck size={40} />
          <div><strong>Lab Cek Fakta</strong><span className="muted">Temukan kesalahan pada jawaban AI dan kenali jenisnya.</span></div>
        </Link>
        <Link to="/latih/kuis" className="card big">
          <CircleHelp size={40} />
          <div><strong>Kuis</strong><span className="muted">Uji pemahaman di empat dimensi: Paham, Gunakan, Evaluasi, Etika.</span></div>
        </Link>
      </div>
    </>
  );
}
