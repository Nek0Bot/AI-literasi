export const DIMENSIONS = [
  { key: 'paham', label: 'Paham' },
  { key: 'gunakan', label: 'Gunakan' },
  { key: 'evaluasi', label: 'Evaluasi' },
  { key: 'etika', label: 'Etika' }
];

export const dimLabel = (k) => DIMENSIONS.find((d) => d.key === k)?.label ?? k;

// attempts: [{dimension, score}] -> { paham: 72, ... } (hanya dimensi yang sudah dicoba)
export function averageByDimension(attempts) {
  const acc = {};
  for (const a of attempts) {
    (acc[a.dimension] ||= []).push(a.score);
  }
  return Object.fromEntries(
    Object.entries(acc).map(([k, v]) => [k, Math.round(v.reduce((s, x) => s + x, 0) / v.length)])
  );
}

// Aturan warna skor (satu aturan untuk seluruh aplikasi):
// >= 70 hijau, 50-69 oranye, < 50 merah
export function scoreTone(v) {
  if (v >= 70) return 'good';
  if (v >= 50) return 'mid';
  return 'low';
}

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
