import { scoreTone } from '../lib/dimensions.js';

export default function ScoreBar({ label, value }) {
  const has = typeof value === 'number';
  return (
    <div className="bar-row">
      <span className="bar-label">{label}</span>
      <div className="bar-track" role="img" aria-label={has ? `${label}: ${value} dari 100` : `${label}: belum ada skor`}>
        <div className={'bar-fill ' + (has ? scoreTone(value) : '')} style={{ width: `${has ? value : 0}%` }} />
      </div>
      <span className="bar-val">{has ? value : '–'}</span>
    </div>
  );
}
