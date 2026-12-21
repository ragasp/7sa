import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_KEY;

export const supabase = createClient(url, key, {
  auth: {
    flowType: 'pkce',
    detectSessionInUrl: true,
    persistSession: true,
    autoRefreshToken: true,
  },
});

export const LIVEKIT_URL = import.meta.env.VITE_LIVEKIT_URL || '';

export async function authHeader() {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) throw new Error('no-session');
  return { Authorization: `Bearer ${token}` };
}

export async function getRoomToken(room) {
  const headers = await authHeader();
  const res = await fetch('/api/token', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ room }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'token-failed');
  return body;
}

export async function askAssistant(messages, context) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25000);
  const auth = await authHeader();
  const res = await fetch('/api/ai', {
    method: 'POST',
    signal: ctrl.signal,
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages, context }),
  });
  const body = await res.json().catch(() => ({}));
  clearTimeout(timer);
  if (!res.ok) throw new Error(body.error || 'ai-failed');
  const text = body.text || '';
  const sources = Array.isArray(body.sources) && body.sources.length
    ? '\n\nالمصادر: ' + body.sources.map((s) => `${s.book} — صفحة ${s.page}`).join(' · ')
    : '';
  return text + sources;
}

export async function uploadBoardImage(blob, sessionId) {
  const path = `${sessionId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const { error } = await supabase.storage.from('cls-boards').upload(path, blob, {
    contentType: 'image/jpeg',
    upsert: false,
  });
  if (error) throw error;
  const { data } = supabase.storage.from('cls-boards').getPublicUrl(path);
  return data.publicUrl;
}

export async function uploadRecording(blob, sessionId, ext = 'webm') {
  const path = `${sessionId}/rec-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from('cls-boards').upload(path, blob, {
    contentType: blob.type || 'video/webm',
    upsert: false,
  });
  if (error) throw error;
  const { data } = supabase.storage.from('cls-boards').getPublicUrl(path);
  return data.publicUrl;
}

export async function uploadPdfFile(blob, sessionId, name = 'file.pdf') {
  const safe = String(name || 'file.pdf').replace(/[^\w.\-]+/g, '_').slice(-60);
  const path = `${sessionId}/${Date.now()}-${safe}`;
  const { error } = await supabase.storage.from('cls-boards').upload(path, blob, {
    contentType: 'application/pdf',
    upsert: false,
  });
  if (error) throw error;
  const { data } = supabase.storage.from('cls-boards').getPublicUrl(path);
  return data.publicUrl;
}
