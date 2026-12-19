import { json } from '../_lib.js';

/**
 * Embedding endpoint for the knowledge-base ingest job.
 * Guarded by a shared key so only our own tooling can call it.
 * POST { texts: string[] }  ->  { vectors: number[][] }
 */
export async function onRequestPost({ request, env }) {
  try {
    const key = request.headers.get('x-kb-key') || '';
    const expected = env.KB_KEY || env.SUPABASE_SERVICE_ROLE_KEY || '';
    if (!expected || key !== expected) return json({ error: 'forbidden' }, 403);
    if (!env.AI) return json({ error: 'ai-unavailable' }, 503);

    const body = await request.json().catch(() => ({}));
    const texts = Array.isArray(body.texts) ? body.texts.filter((t) => typeof t === 'string' && t.trim()) : [];
    if (!texts.length) return json({ error: 'empty' }, 400);
    if (texts.length > 40) return json({ error: 'too-many', max: 40 }, 400);

    const out = await env.AI.run('@cf/baai/bge-m3', { text: texts.map((t) => t.slice(0, 4000)) });
    const vectors = out?.data || out?.result?.data || null;
    if (!vectors) return json({ error: 'no-vectors', raw: JSON.stringify(out).slice(0, 300) }, 502);
    return json({ vectors });
  } catch (e) {
    return json({ error: String(e && e.message ? e.message : e) }, 500);
  }
}
