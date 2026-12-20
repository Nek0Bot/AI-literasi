/**
 * Vercel Serverless Function: RAG Endpoint for Literasi AI Tutor.
 *
 * Fixed pipeline (non-autonomous):
 *   1. Authenticate request via Supabase JWT.
 *   2. Retrieve relevant module chunks via Postgres full-text search RPC (`search_chunks`).
 *   3. Call Groq LLM (OpenAI-compatible API) for one of three modes:
 *      - `answer`  : Answer student question strictly from module chunks with citations.
 *      - `improve` : Suggest a better prompt structure without answering it.
 *      - `verify`  : Fact-check a given claim/answer against module chunks.
 */
import { createClient } from '@supabase/supabase-js';

// --- Configuration ---
const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
const MODEL_MAIN = process.env.LLM_MODEL_MAIN || 'openai/gpt-oss-120b';
const MODEL_LIGHT = process.env.LLM_MODEL_LIGHT || 'openai/gpt-oss-20b';
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;

const MAX_QUESTION_LEN = 1000;
const MAX_ANSWER_LEN = 3000;
const MAX_HISTORY_ITEMS = 6;
const MAX_HISTORY_ITEM_LEN = 1500;
const DEFAULT_TOP_K = 6;

const STOP_WORDS = new Set([
  'yang', 'dan', 'dengan', 'untuk', 'dari', 'adalah', 'apa', 'bagaimana',
  'jelaskan', 'perbedaan', 'itu', 'ini', 'pada', 'dalam', 'atau', 'saya',
  'kamu', 'anda', 'bisa', 'akan', 'tidak', 'ada', 'oleh', 'karena', 'sebagai',
  'cara', 'mengapa', 'kenapa', 'apakah', 'tolong', 'berikan', 'beri', 'contoh',
  'antara', 'lebih', 'agar', 'juga'
]);

// --- LLM & Parsing Helpers ---

/**
 * Calls Groq chat completions API.
 * @param {string} system - System prompt.
 * @param {Array<{role: string, content: string}>} messages - Conversation messages.
 * @param {{model?: string, maxTokens?: number}} options
 * @returns {Promise<string>}
 */
async function callLLM(system, messages, { model = MODEL_MAIN, maxTokens = 1200 } = {}) {
  const payload = {
    model,
    max_completion_tokens: maxTokens,
    messages: [{ role: 'system', content: system }, ...messages]
  };
  if (model.includes('gpt-oss')) {
    payload.reasoning_effort = 'low';
  }

  const response = await fetch(GROQ_ENDPOINT, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${process.env.GROQ_API_KEY}`
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const errText = (await response.text()).slice(0, 200);
    const error = new Error(`LLM ${response.status}: ${errText}`);
    error.status = response.status;
    throw error;
  }

  const data = await response.json();
  return data.choices?.[0]?.message?.content || '';
}

/**
 * Extracts and parses the first JSON object from an LLM text response.
 * @param {string} rawText
 * @returns {object}
 */
function parseJSONObject(rawText) {
  const cleaned = rawText.replace(/```json|```/g, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end < start) {
    throw new Error('Respons LLM bukan format JSON yang valid.');
  }
  return JSON.parse(cleaned.slice(start, end + 1));
}

// --- Search & Formatting Helpers ---

/**
 * Converts free text into a Postgres `tsquery` OR expression with prefix matching.
 * Words >= 4 chars use `:*`; shorter acronyms like `ai`, `ml`, `llm` match exactly.
 * @param {string} text
 * @returns {string}
 */
function buildTsQuery(text) {
  const words = [...new Set((text.toLowerCase().match(/[a-z0-9]{2,}/g) || []))]
    .filter((word) => !STOP_WORDS.has(word))
    .slice(0, 30);

  return words.map((word) => (word.length >= 4 ? `${word}:*` : word)).join(' | ');
}

/**
 * Formats retrieved module chunks for the LLM context window.
 * @param {Array<object>} chunks
 * @returns {string}
 */
function formatContext(chunks) {
  return chunks
    .map((c, idx) => `[${idx + 1}] Modul ${c.module_number} hal.${c.page} (${c.module_title})\n${c.content}`)
    .join('\n\n');
}

/**
 * Maps 1-based citation indices back to structured module source metadata.
 * @param {Array<object>} chunks
 * @param {Array<number>} usedIndices
 * @returns {Array<{label: string, module_id: string, page: number}>}
 */
function mapSources(chunks, usedIndices = []) {
  return usedIndices
    .filter((n) => Boolean(chunks[n - 1]))
    .map((n) => {
      const c = chunks[n - 1];
      return {
        label: `Modul ${c.module_number}, hal.${c.page}`,
        module_id: c.module_id,
        page: c.page
      };
    });
}

/**
 * Generates related search keywords from the user's question and recent history.
 */
async function extractKeywords(question, history) {
  try {
    const context = history
      .slice(-2)
      .map((m) => `${m.role}: ${m.content.slice(0, 300)}`)
      .join('\n');

    const raw = await callLLM(
      'Ubah pertanyaan pengguna menjadi kata kunci untuk mencari materi kuliah literasi AI (Bahasa Indonesia; istilah Inggris boleh). ' +
      'Sertakan sinonim dan istilah terkait, dan perhatikan percakapan sebelumnya bila pertanyaannya lanjutan. ' +
      'Balas HANYA JSON: {"keywords": [maksimal 8 kata/frasa pendek]}.',
      [{ role: 'user', content: `${context ? `${context}\n` : ''}Pertanyaan: ${question}` }],
      { model: MODEL_LIGHT, maxTokens: 500 }
    );
    const { keywords } = parseJSONObject(raw);
    return Array.isArray(keywords) ? keywords.map(String).slice(0, 8) : [];
  } catch {
    return [];
  }
}

/**
 * Executes the `search_chunks` RPC on Supabase.
 */
async function searchChunks(supabase, queryText, limit = DEFAULT_TOP_K) {
  const q = buildTsQuery(queryText);
  if (!q) return [];
  const { data, error } = await supabase.rpc('search_chunks', { q, k: limit });
  if (error) throw new Error(error.message);
  return data || [];
}

/**
 * Normalizes conversation history to alternating user/assistant messages starting with user.
 */
function sanitizeHistory(history) {
  const normalized = (Array.isArray(history) ? history : [])
    .slice(-MAX_HISTORY_ITEMS)
    .filter((m) => ['user', 'assistant'].includes(m?.role) && typeof m?.content === 'string')
    .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_HISTORY_ITEM_LEN) }));

  while (normalized.length && normalized[0].role !== 'user') {
    normalized.shift();
  }
  return normalized;
}

// --- Mode Handlers ---

async function handleAnswer(supabase, { question, history }) {
  const q = String(question || '').slice(0, MAX_QUESTION_LEN).trim();
  if (!q) return { status: 400, body: { error: 'Pertanyaan kosong' } };

  const past = sanitizeHistory(history);
  const keywords = await extractKeywords(q, past);
  const chunks = await searchChunks(supabase, `${q} ${keywords.join(' ')}`);

  let catalog = '';
  if (!chunks.length) {
    const { data: mods } = await supabase
      .from('modules')
      .select('number, title, description')
      .order('number');
    catalog = (mods || []).map((m) => `- Modul ${m.number}: ${m.title} — ${m.description}`).join('\n');
  }

  const systemPrompt =
    'Kamu Tutor AI untuk mata kuliah literasi AI. Jawab dalam Bahasa Indonesia yang ramah, sederhana, dan langsung ke inti (maks 5 kalimat; ' +
    'boleh memakai poin singkat bila pertanyaan meminta langkah atau perbandingan, dan satu contoh bila membantu). ' +
    'Gunakan HANYA materi yang diberikan. Jika materi tidak memuat jawabannya, katakan bahwa topik itu belum ada di modul, ' +
    'lalu beri jawaban singkat dari pengetahuan umum dengan awalan "Di luar modul:" dan used = []. ' +
    'Jika ada DAFTAR MODUL, sebutkan modul yang paling mungkin relevan agar pengguna bisa membukanya. ' +
    'Balas HANYA JSON: {"answer": string, "used": [nomor materi yang kamu pakai]}.';

  const userContent =
    `MATERI:\n${formatContext(chunks) || '(tidak ada materi yang cocok)'}` +
    `${catalog ? `\n\nDAFTAR MODUL:\n${catalog}` : ''}` +
    `\n\nPERTANYAAN: ${q}`;

  const raw = await callLLM(systemPrompt, [...past, { role: 'user', content: userContent }]);
  let parsed;
  try {
    parsed = parseJSONObject(raw);
  } catch {
    parsed = { answer: raw.trim(), used: [] };
  }

  return {
    status: 200,
    body: {
      answer: parsed.answer,
      sources: mapSources(chunks, parsed.used || [])
    }
  };
}

async function handleImprove({ question }) {
  const q = String(question || '').slice(0, MAX_QUESTION_LEN).trim();
  if (!q) return { status: 400, body: { error: 'Pertanyaan kosong' } };

  const raw = await callLLM(
    'Kamu pelatih prompt untuk mahasiswa. Nilai pertanyaan pengguna, lalu tulis ulang menjadi prompt yang lebih baik ' +
    'dengan unsur: peran (bila perlu), tujuan, konteks, dan format jawaban yang diinginkan. Pertahankan maksud asli dan jangan menjawab pertanyaannya. ' +
    'Balas HANYA JSON: {"tip": "1-2 kalimat Bahasa Indonesia tentang apa yang kurang dan cara memperbaikinya", "improved": "prompt yang sudah diperbaiki, siap dikirim"}.',
    [{ role: 'user', content: q }],
    { model: MODEL_LIGHT, maxTokens: 800 }
  );
  const parsed = parseJSONObject(raw);

  return {
    status: 200,
    body: {
      tip: String(parsed.tip || '').trim(),
      improved: String(parsed.improved || '').trim()
    }
  };
}

async function handleVerify(supabase, { answer }) {
  const a = String(answer || '').slice(0, MAX_ANSWER_LEN).trim();
  if (!a) return { status: 400, body: { error: 'Jawaban kosong' } };

  const chunks = await searchChunks(supabase, a);
  if (!chunks.length) {
    return {
      status: 200,
      body: {
        verdict: 'tidak_ditemukan',
        note: 'Tidak ada bagian modul yang membahas klaim ini. Periksa ke sumber lain.',
        sources: []
      }
    };
  }

  const raw = await callLLM(
    'Kamu pemeriksa fakta. Bandingkan JAWABAN dengan MATERI. verdict: "didukung" bila materi mendukung seluruh klaim, ' +
    '"sebagian" bila hanya sebagian, "tidak_didukung" bila bertentangan atau tidak ada dasarnya. ' +
    'Balas HANYA JSON: {"verdict": string, "note": "alasan 1-2 kalimat Bahasa Indonesia", "evidence": [nomor materi]}.',
    [{ role: 'user', content: `MATERI:\n${formatContext(chunks)}\n\nJAWABAN:\n${a}` }],
    { maxTokens: 900 }
  );
  const parsed = parseJSONObject(raw);

  return {
    status: 200,
    body: {
      verdict: parsed.verdict,
      note: parsed.note,
      sources: mapSources(chunks, parsed.evidence || [])
    }
  };
}

// --- Authentication Helper ---

async function authenticateRequest(req) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return { error: 'Belum masuk', status: 401 };

  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false }
  });

  const { data } = await supabase.auth.getUser(token);
  if (!data?.user) return { error: 'Sesi tidak valid', status: 401 };

  return { supabase };
}

// --- Main Serverless Handler ---

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Gunakan POST' });
  }
  if (!process.env.GROQ_API_KEY) {
    return res.status(500).json({ error: 'GROQ_API_KEY belum diatur' });
  }

  const auth = await authenticateRequest(req);
  if (auth.error) {
    return res.status(auth.status).json({ error: auth.error });
  }

  try {
    const body = req.body || {};
    let result;

    switch (body.mode) {
      case 'answer':
        result = await handleAnswer(auth.supabase, body);
        break;
      case 'improve':
        result = await handleImprove(body);
        break;
      case 'verify':
        result = await handleVerify(auth.supabase, body);
        break;
      default:
        result = { status: 400, body: { error: 'mode tidak dikenal' } };
    }

    return res.status(result.status).json(result.body);
  } catch (err) {
    console.error('[api/ai]', err);
    if (err.status === 429) {
      return res.status(429).json({ error: 'Kuota Tutor AI sedang penuh. Coba lagi beberapa saat.' });
    }
    return res.status(500).json({ error: 'Terjadi kesalahan pada Tutor AI. Coba lagi.' });
  }
}
