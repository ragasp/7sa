import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

// If anything blows up before React can paint, say so on screen instead of
// leaving a blank page (that is impossible to debug from a phone screenshot).
function showFatal(message) {
  try {
    let box = document.getElementById('fatal');
    if (!box) {
      box = document.createElement('div');
      box.id = 'fatal';
      box.dir = 'rtl';
      box.style.cssText =
        'position:fixed;inset-inline:12px;top:12px;z-index:99999;background:#7a1f14;color:#fff;' +
        'font:600 13px/1.6 Tajawal,system-ui,sans-serif;padding:12px 14px;border-radius:12px;' +
        'box-shadow:0 8px 30px rgba(0,0,0,.35);white-space:pre-wrap;direction:rtl';
      document.body.appendChild(box);
    }
    box.textContent = 'حصل خطأ في التحميل — ابعت الصورة دي:\n' + message;
  } catch (e) {
    /* ignore */
  }
}

window.addEventListener('error', (e) => {
  if (e?.target && e.target !== window && e.target.tagName) {
    showFatal(`failed to load ${e.target.tagName}: ${e.target.src || e.target.href || ''}`);
    return;
  }
  showFatal(String(e?.message || e?.error || 'unknown error'));
});
window.addEventListener('unhandledrejection', (e) => {
  showFatal(String(e?.reason?.message || e?.reason || 'unhandled rejection'));
});

createRoot(document.getElementById('root')).render(<App />);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  // Always revalidate the worker script so a new deploy lands on the next visit.
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloaded) return;
    reloaded = true;
    if (!window.location.hash.startsWith('#/room')) window.location.reload();
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {});
  });
}
