import { useEffect, useState } from 'react';
import { BookOpen, Bot, BrainCircuit, GraduationCap, Lightbulb, Rocket, Scale, ScanFace, SearchCheck, ShieldCheck, Sparkles, Wand2 } from 'lucide-react';
import { supabase } from './supabase.js';

export const ICONS = { BookOpen, Bot, BrainCircuit, GraduationCap, Lightbulb, Rocket, Scale, ScanFace, SearchCheck, ShieldCheck, Sparkles, Wand2 };
const TONES = 7; // jumlah warna gradasi (t0..t6, lihat styles.css)

// [pola judul, nama ikon, nada warna]
const RULES = [
  [/prompt/, 'Wand2', 1],
  [/halusinasi|cek fakta|verifikasi/, 'SearchCheck', 2],
  [/deepfake|misinformasi|hoaks/, 'ScanFace', 3],
  [/bias|keadilan/, 'Scale', 5],
  [/privasi|keamanan/, 'ShieldCheck', 4],
  [/hak cipta|integritas|akademik/, 'GraduationCap', 6],
  [/chatbot|bahasa besar|llm/, 'Bot', 0],
  [/machine|deep learning|dasar/, 'BrainCircuit', 5],
  [/belajar|riset/, 'Lightbulb', 1],
  [/kerja|masa depan/, 'Rocket', 3]
];
const BY_DIM = { paham: ['BrainCircuit', 0], gunakan: ['Wand2', 1], evaluasi: ['SearchCheck', 2], etika: ['Scale', 4] };

// Pilihan awal berdasarkan judul/dimensi
export function preferredCover(mod) {
  const t = (mod?.title || '').toLowerCase();
  for (const [re, icon, tone] of RULES) if (re.test(t)) return { icon, tone };
  const d = BY_DIM[mod?.dimension];
  return d ? { icon: d[0], tone: d[1] } : { icon: 'Sparkles', tone: 0 };
}

// Beri tiap modul pasangan (ikon, warna) yang unik: ikon atau warna boleh sama, tetapi tidak keduanya.
export function assignCovers(mods) {
  const used = new Set();
  const out = new Map();
  [...mods].sort((a, b) => (a.number ?? 0) - (b.number ?? 0) || a.id - b.id).forEach((m) => {
    const { icon, tone } = preferredCover(m);
    let t = tone;
    for (let i = 0; i < TONES && used.has(`${icon}:${t}`); i++) t = (t + 1) % TONES;
    used.add(`${icon}:${t}`);
    out.set(m.id, { icon, tone: t });
  });
  return out;
}

// Daftar modul diambil sekali lalu dipakai bersama agar sampul konsisten di semua halaman.
let cache = null;
const loadCovers = () => (cache ||= supabase.from('modules').select('id, number, title, dimension').then(({ data }) => assignCovers(data || [])));
export function useCovers() {
  const [covers, setCovers] = useState(null);
  useEffect(() => { loadCovers().then(setCovers); }, []);
  return covers;
}
