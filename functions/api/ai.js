import { json } from '../_lib.js';

const SYSTEM_BASE =
  'انت "مساعد 7SA"، مساعد تعليمي مصري بيساعد المدرّسة وسط الحصة. ردّ بالعربي المصري، مختصر وعملي.';

const SYSTEM_NO_KB =
  'لو مفيش مقاطع من الكتاب في السياق، قول بصراحة إن السؤال ده مش موجود في المادة اللي عندك، ولو هتفيد المدرّسة بمعلومة عامة قول إنها من برّه الكتاب. ممنوع تخترع أرقام صفحات أو أسماء كتب.';

const SYSTEM_KB =
  'لو فيه مقاطع من كتاب تحت، ابني إجابتك عليها الأول، واذكر المصدر في آخر الإجابة بالشكل ده: (اسم الكتاب — صفحة رقم). لو المقاطع مش كفاية، قول إن المعلومة مش موجودة في المادة وقول اللي انت عارفه بوضوح إنه من برّه الكتاب. متخترعش أرقام صفحات.';

async function embed(env, text) {
  try {
    const out = await env.AI.run('@cf/baai/bge-m3', { text: [text.slice(0, 2000)] });
    const v = out?.data?.[0] || out?.result?.data?.[0] || null;
    return v;
  } catch (e) {
    return null;
  }
}

async function retrieve(env, question, count = 6) {
  const url = env.SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_KEY;
  if (!url || !key) return [];
  const vector = await embed(env, question);
  if (!vector) return [];
  try {
    const res = await fetch(`${url}/rest/v1/rpc/match_kb_chunks`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query_embedding: vector, match_count: count }),
    });
    if (!res.ok) return [];
    const rows = await res.json();
    return Array.isArray(rows) ? rows.filter((r) => r && r.content && r.similarity > 0.2) : [];
  } catch (e) {
    return [];
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json().catch(() => ({}));
    const messages = Array.isArray(body.messages) ? body.messages : [];
    const context = String(body.context || '').slice(0, 6000);
    const useKb = body.kb !== false;

    if (!messages.length) return json({ error: 'empty' }, 400);

    // only signed-in 7SA users may spend the AI quota
    const jwt = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    if (!jwt) return json({ error: 'unauthorized' }, 401);
    if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return json({ error: 'auth-unavailable' }, 503);
    const who = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
      headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${jwt}` },
    });
    if (!who.ok) return json({ error: 'unauthorized' }, 401);
    const account = await who.json().catch(() => null);
    if (!account?.id) return json({ error: 'unauthorized' }, 401);

    if (!env.AI) return json({ error: 'ai-unavailable' }, 503);

    const clean = messages
      .filter((m) => m && typeof m.content === 'string' && ['system', 'user', 'assistant'].includes(m.role))
      .slice(-12)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));

    const question = [...clean].reverse().find((m) => m.role === 'user')?.content || '';
    const hits = useKb && question ? await retrieve(env, question, 6) : [];

    if (!clean.some((m) => m.role === 'system')) clean.unshift({ role: 'system', content: SYSTEM_BASE });
    if (hits.length) clean.push({ role: 'system', content: SYSTEM_KB });
    else if (useKb) clean.push({ role: 'system', content: SYSTEM_NO_KB });
    if (hits.length) {
      const material = hits
        .map((h, i) => `[${i + 1}] (${h.book} — صفحة ${h.page})\n${String(h.content).slice(0, 1200)}`)
        .join('\n\n');
      clean.push({ role: 'system', content: `مقاطع من المادة:\n${material}` });
    }
    if (context) clean.push({ role: 'system', content: `سياق الحصة الحالية:\n${context}` });

    const models = ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/meta/llama-3.1-8b-instruct'];

    let lastErr = null;
    for (const model of models) {
      try {
        const out = await env.AI.run(model, {
          messages: clean,
          max_tokens: 700,
          temperature: 0.3,
        });
        const text = (out && (out.response || out.result || '')) + '';
        if (text && text.trim()) {
          const sources = hits.map((h) => ({ book: h.book, page: h.page, similarity: Math.round((h.similarity || 0) * 100) / 100 }));
          return json({ text: text.trim(), model, sources });
        }
      } catch (e) {
        lastErr = e;
      }
    }
    return json({ error: 'ai-failed', detail: String(lastErr || '') }, 502);
  } catch (e) {
    return json({ error: String(e && e.message ? e.message : e) }, 500);
  }
}
