import { supabase } from './supabase.js';

export async function callAI(body) {
  const { data } = await supabase.auth.getSession();
  const r = await fetch('/api/ai', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${data.session?.access_token || ''}`
    },
    body: JSON.stringify(body)
  });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(json.error || 'Permintaan gagal');
  return json;
}
