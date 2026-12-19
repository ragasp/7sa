import { json } from '../_lib.js';

function b64url(bytes) {
  let str = '';
  const arr = new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) str += String.fromCharCode(arr[i]);
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function signJwt(secret, payload) {
  const enc = new TextEncoder();
  const header = { alg: 'HS256', typ: 'JWT' };
  const data = `${b64url(enc.encode(JSON.stringify(header)))}.${b64url(enc.encode(JSON.stringify(payload)))}`;
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ]);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(data));
  return `${data}.${b64url(sig)}`;
}

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json().catch(() => ({}));
    const room = String(body.room || '').trim();
    if (!room) return json({ error: 'room-required' }, 400);

    const auth = request.headers.get('Authorization') || '';
    const jwt = auth.replace(/^Bearer\s+/i, '');
    if (!jwt) return json({ error: 'unauthorized' }, 401);

    const userRes = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
      headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${jwt}` },
    });
    if (!userRes.ok) return json({ error: 'unauthorized' }, 401);
    const user = await userRes.json();
    if (!user?.id) return json({ error: 'unauthorized' }, 401);

    const svc = {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
    };

    const roomRes = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/cls_room_info`, {
      method: 'POST',
      headers: svc,
      body: JSON.stringify({ p_room: room }),
    });
    const info = await roomRes.json();
    if (!info || !info.room) return json({ error: 'not-found' }, 404);
    if (info.status !== 'live') return json({ error: 'ended' }, 403);

    const profRes = await fetch(
      `${env.SUPABASE_URL}/rest/v1/cls_profiles?id=eq.${user.id}&select=display_name,avatar_url,role`,
      { headers: svc }
    );
    const profRows = await profRes.json().catch(() => []);
    const prof = Array.isArray(profRows) ? profRows[0] || {} : {};

    const isHost = info.host_id === user.id;
    const name = prof.display_name || user.email || 'ضيف';
    const now = Math.floor(Date.now() / 1000);

    const token = await signJwt(env.LIVEKIT_API_SECRET, {
      iss: env.LIVEKIT_API_KEY,
      sub: user.id,
      name,
      nbf: now - 20,
      iat: now,
      exp: now + 60 * 60 * 8,
      video: {
        room,
        roomJoin: true,
        canPublish: true,
        canSubscribe: true,
        canPublishData: true,
        roomAdmin: isHost,
        roomCreate: false,
      },
      metadata: JSON.stringify({ name, avatar: prof.avatar_url || '', host: isHost }),
    });

    return json({ token, url: env.LIVEKIT_URL, isHost });
  } catch (e) {
    return json({ error: String(e && e.message ? e.message : e) }, 500);
  }
}
