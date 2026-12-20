/**
 * 7SA security checks — run against the live deployment.
 *
 *   SITE_URL=https://hessaty-class.pages.dev \
 *   SUPABASE_URL=... SUPABASE_ANON_KEY=... \
 *   node tests/security.test.mjs
 *
 * Optional (only used to prove secrets never reach the browser):
 *   SUPABASE_SERVICE_ROLE_KEY, LIVEKIT_API_SECRET, KB_KEY
 *
 * No dependencies: plain fetch + node:test.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

const SITE = (process.env.SITE_URL || 'https://hessaty-class.pages.dev').replace(/\/$/, '');
const SB = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const ANON = process.env.SUPABASE_ANON_KEY || '';
const anonHeaders = { apikey: ANON, Authorization: `Bearer ${ANON}` };

const APP_TABLES = [
  'cls_profiles',
  'cls_settings',
  'cls_sessions',
  'cls_attendance',
  'cls_notes',
  'cls_kb_chunks',
  'cls_login_attempts',
];

test('the site answers and serves the SPA shell', async () => {
  const res = await fetch(SITE + '/');
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /7SA/);
  assert.match(html, /assets\/index-[A-Za-z0-9_-]+\.js/);
});

test('security headers are present', async () => {
  const res = await fetch(SITE + '/');
  const h = res.headers;
  const csp = h.get('content-security-policy') || '';
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /script-src 'self'/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /object-src 'none'/);
  assert.match(h.get('strict-transport-security') || '', /max-age=\d{6,}/);
  assert.equal((h.get('x-frame-options') || '').toUpperCase(), 'DENY');
  assert.equal((h.get('x-content-type-options') || '').toLowerCase(), 'nosniff');
  assert.match(h.get('referrer-policy') || '', /strict-origin-when-cross-origin/);
  assert.match(h.get('permissions-policy') || '', /camera=\(\)/);
});

test('the browser bundle carries no server-side secret', async () => {
  const html = await (await fetch(SITE + '/')).text();
  const js = html.match(/assets\/index-[A-Za-z0-9_-]+\.js/)[0];
  const bundle = await (await fetch(`${SITE}/${js}`)).text();
  const secrets = {
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    LIVEKIT_API_SECRET: process.env.LIVEKIT_API_SECRET,
    KB_KEY: process.env.KB_KEY,
  };
  for (const [name, value] of Object.entries(secrets)) {
    if (!value || value.length < 12) continue;
    assert.equal(bundle.includes(value), false, `${name} leaked into the bundle`);
  }
  assert.equal(/SUPABASE_SERVICE_ROLE_KEY|LIVEKIT_API_SECRET/.test(bundle), false);
});

test('anonymous visitors cannot read any app table', async (t) => {
  if (!SB || !ANON) return t.skip('no Supabase credentials in env');
  for (const table of APP_TABLES) {
    const res = await fetch(`${SB}/rest/v1/${table}?select=*&limit=1`, { headers: anonHeaders });
    const body = await res.text();
    const leaked = res.ok && Array.isArray(JSON.parse(body || '[]')) && JSON.parse(body || '[]').length > 0;
    assert.equal(leaked, false, `${table} returned rows to an anonymous caller`);
  }
});

test('anonymous visitors cannot call the knowledge-base search', async (t) => {
  if (!SB || !ANON) return t.skip('no Supabase credentials in env');
  const res = await fetch(`${SB}/rest/v1/rpc/match_kb_chunks`, {
    method: 'POST',
    headers: { ...anonHeaders, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query_embedding: [0.1, 0.2], match_count: 3 }),
  });
  assert.equal(res.ok, false);
});

test('the AI endpoint refuses callers without a session', async () => {
  const res = await fetch(`${SITE}/api/ai`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'user', content: 'hi' }] }),
  });
  assert.equal(res.status, 401);
});

test('the AI endpoint refuses a forged token', async () => {
  const res = await fetch(`${SITE}/api/ai`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer not-a-real-jwt' },
    body: JSON.stringify({ messages: [{ role: 'user', content: 'hi' }] }),
  });
  assert.equal(res.status, 401);
});

test('the LiveKit token endpoint refuses callers without a session', async () => {
  const res = await fetch(`${SITE}/api/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ room: 'x' }),
  });
  assert.equal(res.status, 401);
});

test('the embedding endpoint is closed without the shared key', async () => {
  const res = await fetch(`${SITE}/api/embed`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ texts: ['hello'] }),
  });
  assert.equal(res.status, 403);
});
