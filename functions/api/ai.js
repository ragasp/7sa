import { json } from '../_lib.js';

const SYSTEM_FALLBACK =
  'انت "مساعد حصتي"، مساعد تعليمي مصري بيساعد المدرّسة وسط الحصة. ردّ بالعربي المصري، مختصر وعملي.';

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json().catch(() => ({}));
    const messages = Array.isArray(body.messages) ? body.messages : [];
    const context = String(body.context || '').slice(0, 6000);

    if (!messages.length) return json({ error: 'empty' }, 400);
    if (!env.AI) return json({ error: 'ai-unavailable' }, 503);

    const clean = messages
      .filter((m) => m && typeof m.content === 'string' && ['system', 'user', 'assistant'].includes(m.role))
      .slice(-12)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));

    if (!clean.some((m) => m.role === 'system')) clean.unshift({ role: 'system', content: SYSTEM_FALLBACK });
    if (context) clean.push({ role: 'system', content: `سياق الحصة الحالية:\n${context}` });

    const models = [
      '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
      '@cf/meta/llama-3.1-8b-instruct',
    ];

    let lastErr = null;
    for (const model of models) {
      try {
        const out = await env.AI.run(model, {
          messages: clean,
          max_tokens: 900,
          temperature: 0.5,
        });
        const text = (out && (out.response || out.result || '')) + '';
        if (text && text.trim()) return json({ text: text.trim(), model });
      } catch (e) {
        lastErr = e;
      }
    }
    return json({ error: 'ai-failed', detail: String(lastErr || '') }, 502);
  } catch (e) {
    return json({ error: String(e && e.message ? e.message : e) }, 500);
  }
}
