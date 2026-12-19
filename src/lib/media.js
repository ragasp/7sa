// Media helpers. Every getUserMedia call goes through one queue so the browser
// never sees two permission requests at once (Chrome answers the second with
// "this site cannot request permission").

let inFlight = null;

export function canUseDevices() {
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
}

export function isMobile() {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

export function canShareScreen() {
  if (typeof navigator === 'undefined') return false;
  if (!navigator.mediaDevices?.getDisplayMedia) return false;
  return !isMobile();
}

function classify(e) {
  const name = e?.name || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') return 'denied';
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return 'notfound';
  if (name === 'NotReadableError' || name === 'TrackStartError') return 'busy';
  if (name === 'SecurityError') return 'security';
  if (name === 'OverconstrainedError') return 'constraints';
  if (String(e?.message || '').includes('permission')) return 'security';
  return 'unknown';
}

/**
 * Opens the microphone once and KEEPS the stream. The caller publishes this
 * exact track, so the device that just answered the permission prompt is the
 * one that goes on air (no second getUserMedia, which Android often refuses).
 */
export async function acquireMicStream() {
  if (!canUseDevices()) return { ok: false, reason: 'unsupported' };
  if (!window.isSecureContext) return { ok: false, reason: 'insecure' };
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: false,
    });
    const track = stream.getAudioTracks()[0];
    if (!track) return { ok: false, reason: 'notfound' };
    return { ok: true, stream, track };
  } catch (e) {
    return { ok: false, reason: classify(e), detail: e?.message || String(e) };
  }
}

export function stopStream(stream) {
  try {
    stream?.getTracks?.().forEach((t) => t.stop());
  } catch (e) {
    /* ignore */
  }
}

/** One shared microphone request. Reuses an in-flight promise. */
export function requestMic() {
  if (inFlight) return inFlight;
  if (!canUseDevices()) return Promise.resolve({ ok: false, reason: 'unsupported' });
  if (!window.isSecureContext) return Promise.resolve({ ok: false, reason: 'insecure' });
  inFlight = navigator.mediaDevices
    .getUserMedia({ audio: true, video: false })
    .then((stream) => {
      stream.getTracks().forEach((t) => t.stop());
      return { ok: true };
    })
    .catch((e) => ({ ok: false, reason: classify(e), detail: e?.message || String(e) }))
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

export function requestCam() {
  if (!canUseDevices()) return Promise.resolve({ ok: false, reason: 'unsupported' });
  return navigator.mediaDevices
    .getUserMedia({ audio: false, video: { width: 640 } })
    .then((stream) => {
      stream.getTracks().forEach((t) => t.stop());
      return { ok: true };
    })
    .catch((e) => ({ ok: false, reason: classify(e), detail: e?.message || String(e) }));
}

export async function permissionState() {
  try {
    const mic = await navigator.permissions.query({ name: 'microphone' });
    const cam = await navigator.permissions.query({ name: 'camera' });
    return { mic: mic.state, cam: cam.state };
  } catch (e) {
    return { mic: 'unknown', cam: 'unknown' };
  }
}

export function deviceMessage(reason) {
  switch (reason) {
    case 'denied':
      return 'المتصفح رفض إذن المايك. اضغط أيقونة القفل (أو ⓘ) جنب عنوان الموقع ← الأذونات ← اسمح بالمايك والكاميرا. ولو الأندرويد نفسه مانع المايك عن Chrome: إعدادات الجهاز ← التطبيقات ← Chrome ← الأذونات ← المايك.';
    case 'notfound':
      return 'مفيش مايك متاح على الجهاز. وصّل مايك أو هيدفون وجرّب تاني.';
    case 'busy':
      return 'المايك مشغول في تطبيق تاني (مكالمة أو تسجيل). اقفله وجرّب تاني.';
    case 'security':
      return 'المتصفح مش سامح للموقع يطلب الإذن. افتح الرابط في Chrome نفسه (مش من جوه تطبيق تاني)، وجرّب تاني.';
    case 'insecure':
      return 'لازم تفتح الموقع على https:// عشان الكاميرا والمايك يشتغلوا.';
    case 'unsupported':
      return 'المتصفح ده مش بيدعم الكاميرا والمايك. جرّب Chrome أو Safari.';
    case 'constraints':
      return 'إعدادات الكاميرا مش مناسبة للجهاز ده. جرّب تقفل الكاميرا وتفتحها تاني.';
    default:
      return 'مش قادرين نوصل للمايك. اضغط «إعادة المحاولة»، ولو كررت: اقفل الصفحة وافتحها من جديد.';
  }
}
