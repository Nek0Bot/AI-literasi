/**
 * Vercel Serverless Function: Keep-Alive / Health Check Ping
 *
 * Dipanggil secara berkala oleh Vercel Cron (`vercel.json`) atau layanan cron
 * eksternal (mis. cron-job.org / UptimeRobot) untuk mencegah project Supabase
 * free-tier ter-pause karena inaktif.
 *
 * Mendukung header opsional `Authorization: Bearer <CRON_SECRET>` bila
 * environment variable `CRON_SECRET` diatur di Vercel.
 */
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ ok: false, error: 'Gunakan GET atau HEAD' });
  }

  // Opsional: proteksi dengan CRON_SECRET jika diatur
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const authHeader = req.headers.authorization || '';
    if (authHeader !== `Bearer ${secret}`) {
      return res.status(401).json({ ok: false, error: 'Unauthorized' });
    }
  }

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return res.status(500).json({ ok: false, error: 'Konfigurasi Supabase belum lengkap' });
  }

  try {
    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false }
    });

    // Query ringan untuk memastikan koneksi Postgres tetap aktif
    const { error } = await supabase
      .from('modules')
      .select('id', { head: true, count: 'exact' })
      .limit(1);

    if (error) {
      throw new Error(error.message);
    }

    return res.status(200).json({
      ok: true,
      service: 'literasi-ai',
      db: 'reachable',
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    console.error('[api/ping]', err);
    return res.status(500).json({
      ok: false,
      db: 'error',
      error: err.message
    });
  }
}
