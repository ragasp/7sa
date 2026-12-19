import React, { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Shared canvas board. Strokes use normalized coords (0..1) inside the
 * "content box" so every screen shows the same drawing.
 * Drawing is incremental: only new points are painted, so long lessons
 * stay smooth even with thousands of strokes.
 */
export default function Whiteboard({
  strokes,
  onStrokeStart,
  onStrokePoint,
  onStrokeEnd,
  canDraw = true,
  tool = 'pen',
  color = '#D9603B',
  size = 3,
  background = null,
  contentAspect = null,
  className = '',
  overlay = false,
}) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const imgRef = useRef(null);
  const drawingRef = useRef(null);
  const drawnRef = useRef(new Map()); // strokeId -> points already painted
  const sizeRef = useRef({ w: 0, h: 0, box: { x: 0, y: 0, w: 0, h: 0 } });
  const [, force] = useState(0);

  useEffect(() => {
    if (!background) {
      imgRef.current = null;
      force((n) => n + 1);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imgRef.current = img;
      force((n) => n + 1);
    };
    img.src = background;
  }, [background]);

  const computeContent = useCallback(
    (w, h) => {
      if (!contentAspect) return { x: 0, y: 0, w, h };
      const boxAspect = w / h;
      if (contentAspect > boxAspect) {
        const ch = w / contentAspect;
        return { x: 0, y: (h - ch) / 2, w, h: ch };
      }
      const cw = h * contentAspect;
      return { x: (w - cw) / 2, y: 0, w: cw, h };
    },
    [contentAspect]
  );

  const paintStroke = useCallback((ctx, s, box) => {
    if (!s.points || !s.points.length) return;
    const pts = s.points.map(([nx, ny]) => [box.x + nx * box.w, box.y + ny * box.h]);
    ctx.globalCompositeOperation = s.erase ? 'destination-out' : 'source-over';
    ctx.strokeStyle = s.color || '#D9603B';
    ctx.lineWidth = Math.max(1.4, (s.size || 3) * (Math.max(box.w, box.h) / 760));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.beginPath();
    if (pts.length === 1) {
      ctx.arc(pts[0][0], pts[0][1], ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fillStyle = s.color || '#D9603B';
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      return;
    }
    ctx.moveTo(pts[0][0], pts[0][1]);
    if (pts.length === 2) {
      ctx.lineTo(pts[1][0], pts[1][1]);
    } else {
      for (let i = 1; i < pts.length - 1; i++) {
        const xc = (pts[i][0] + pts[i + 1][0]) / 2;
        const yc = (pts[i][1] + pts[i + 1][1]) / 2;
        ctx.quadraticCurveTo(pts[i][0], pts[i][1], xc, yc);
      }
      const last = pts[pts.length - 1];
      const prev = pts[pts.length - 2];
      ctx.quadraticCurveTo(prev[0], prev[1], last[0], last[1]);
    }
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
  }, []);

  const fullRedraw = useCallback(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const rect = wrap.getBoundingClientRect();
    const W = Math.max(1, Math.floor(rect.width));
    const H = Math.max(1, Math.floor(rect.height));
    if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
      canvas.width = W * dpr;
      canvas.height = H * dpr;
    }
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const box = computeContent(W, H);
    sizeRef.current = { w: W, h: H, box };
    if (imgRef.current && background) ctx.drawImage(imgRef.current, box.x, box.y, box.w, box.h);

    ctx.save();
    ctx.beginPath();
    ctx.rect(box.x, box.y, box.w, box.h);
    ctx.clip();
    drawnRef.current = new Map();
    for (const s of strokes) {
      paintStroke(ctx, s, box);
      drawnRef.current.set(s.id, s.points.length);
    }
    ctx.restore();
  }, [strokes, background, computeContent, paintStroke]);

  // incremental painting on every stroke change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { w, h, box } = sizeRef.current;
    if (!w || !h) {
      fullRedraw();
      return;
    }
    // undo / clear / remote snapshot -> full repaint
    const drawn = drawnRef.current;
    const currentIds = new Set(strokes.map((s) => s.id));
    let needsFull = false;
    for (const id of drawn.keys()) {
      if (!currentIds.has(id)) {
        needsFull = true;
        break;
      }
    }
    if (needsFull || strokes.length === 0) {
      fullRedraw();
      return;
    }

    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.save();
    ctx.beginPath();
    ctx.rect(box.x, box.y, box.w, box.h);
    ctx.clip();
    for (const s of strokes) {
      const done = drawn.get(s.id) || 0;
      if (done >= s.points.length) continue;
      if (done === 0) {
        paintStroke(ctx, s, box);
      } else {
        // paint only the tail, starting from the last painted point
        const tail = { ...s, points: s.points.slice(done - 1) };
        paintStroke(ctx, tail, box);
      }
      drawn.set(s.id, s.points.length);
    }
    ctx.restore();
  }, [strokes, fullRedraw, paintStroke]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const ro = new ResizeObserver(() => fullRedraw());
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [fullRedraw]);

  function pos(e) {
    const wrap = wrapRef.current;
    const rect = wrap.getBoundingClientRect();
    const box = computeContent(rect.width, rect.height);
    const nx = (e.clientX - rect.left - box.x) / box.w;
    const ny = (e.clientY - rect.top - box.y) / box.h;
    return [Math.min(1, Math.max(0, nx)), Math.min(1, Math.max(0, ny))];
  }

  function down(e) {
    if (!canDraw) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const stroke = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      color,
      size,
      erase: tool === 'eraser',
      points: [pos(e)],
    };
    drawingRef.current = stroke;
    onStrokeStart?.(stroke);
  }

  function move(e) {
    if (!drawingRef.current) return;
    const s = drawingRef.current;
    s.points.push(pos(e));
    onStrokePoint?.(s, s.points[s.points.length - 1]);
  }

  function up() {
    if (!drawingRef.current) return;
    const s = drawingRef.current;
    drawingRef.current = null;
    onStrokeEnd?.(s);
  }

  return (
    <div
      ref={wrapRef}
      className={`relative h-full w-full ${overlay ? '' : 'rounded-2xl border border-white/10 bg-[#0e1f1a]'} ${className}`}
    >
      <canvas
        ref={canvasRef}
        className={`absolute inset-0 h-full w-full ${canDraw ? 'canvas-board' : 'pointer-events-none'}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerLeave={up}
        onPointerCancel={up}
      />
      {!background && strokes.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 text-center">
          <p className="text-[13.5px] font-bold text-chalk/30">السبورة فاضية — ارسم أو حمّل PDF</p>
          <p className="text-[11.5px] text-chalk/20">القلم شغال باللمس وبالماوس</p>
        </div>
      )}
    </div>
  );
}
