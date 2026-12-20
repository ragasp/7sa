export function fmtTime(ts) {
  const d = ts instanceof Date ? ts : new Date(ts);
  return d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', hour12: true });
}

export function fmtDate(ts) {
  const d = ts instanceof Date ? ts : new Date(ts);
  return d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' });
}

export function fmtDateShort(ts) {
  const d = ts instanceof Date ? ts : new Date(ts);
  return d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' });
}

export function fmtDuration(ms) {
  if (!Number.isFinite(ms)) return '00:00';
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

export function initials(name) {
  const n = (name || '').trim();
  if (!n) return '؟';
  const parts = n.split(/\s+/);
  return parts.length > 1 ? parts[0][0] + parts[1][0] : n.slice(0, 2);
}

export function avatarColor(seed) {
  const colors = ['#D9603B', '#6E9C8B', '#C58A3D', '#4F7A6C', '#A9553B', '#7C7F5A'];
  let h = 0;
  for (let i = 0; i < (seed || '').length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return colors[h % colors.length];
}

export function randomCode(len = 6) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  const buf = new Uint32Array(len);
  crypto.getRandomValues(buf);
  for (let i = 0; i < len; i++) out += alphabet[buf[i] % alphabet.length];
  return out;
}

export function randomId(len = 12) {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  const buf = new Uint32Array(len);
  crypto.getRandomValues(buf);
  for (let i = 0; i < len; i++) out += alphabet[buf[i] % alphabet.length];
  return out;
}

export function fmtData(bytes) {
  const b = Number(bytes) || 0;
  if (b <= 0) return '0 ميجا';
  const mb = b / (1024 * 1024);
  if (mb < 1) return `${Math.max(1, Math.round(b / 1024))} كيلو`;
  if (mb < 1024) return `${mb.toFixed(mb < 10 ? 1 : 0)} ميجا`;
  return `${(mb / 1024).toFixed(2)} جيجا`;
}
