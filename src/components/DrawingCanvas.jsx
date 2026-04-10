import { useRef, useEffect, useState } from 'react';
import { useOthers, useUpdateMyPresence, useBroadcastEvent, useEventListener } from '../liveblocks.config';

const PALETTE = ['#9b8fff', '#ff8ac1', '#6eb5ff', '#b5e85a', '#ff7a5a', '#5ac8f5'];
const FADE_DELAY    = 1000;  // ms opaque after stroke completes
const FADE_DURATION = 2000;  // ms to fade out (total lifetime = 3s)

function getUserColor(name) {
  return PALETTE[(name || 'Anonymous').charCodeAt(0) % PALETTE.length];
}

function chaikin(pts, iterations = 2) {
  if (pts.length < 3) return pts;
  let result = pts;
  for (let iter = 0; iter < iterations; iter++) {
    const out = [result[0]];
    for (let i = 0; i < result.length - 1; i++) {
      const p0 = result[i], p1 = result[i + 1];
      out.push({ x: 0.75 * p0.x + 0.25 * p1.x, y: 0.75 * p0.y + 0.25 * p1.y });
      out.push({ x: 0.25 * p0.x + 0.75 * p1.x, y: 0.25 * p0.y + 0.75 * p1.y });
    }
    out.push(result[result.length - 1]);
    result = out;
  }
  return result;
}

function drawStroke(ctx, pts, color, alpha, w, h) {
  const smoothed = chaikin(pts);
  if (smoothed.length < 2) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(smoothed[0].x * w, smoothed[0].y * h);
  for (let i = 1; i < smoothed.length; i++) {
    ctx.lineTo(smoothed[i].x * w, smoothed[i].y * h);
  }
  ctx.stroke();
  ctx.restore();
}

export default function DrawingCanvas({ activeSlide, isFullscreen, userName }) {
  const canvasRef          = useRef(null);
  const isDrawingRef       = useRef(false);
  const currentPointsRef   = useRef([]);
  const fadingStrokesRef   = useRef([]); // [{ points, color, startedAt }]
  const othersRef          = useRef([]);
  const drawModeRef        = useRef(false);
  const [drawMode, setDrawMode] = useState(false);

  const color            = getUserColor(userName);
  const others           = useOthers();
  const updateMyPresence = useUpdateMyPresence();
  const broadcastEvent   = useBroadcastEvent();

  // Keep othersRef in sync for RAF loop
  useEffect(() => { othersRef.current = others; }, [others]);

  // Reset draw mode when exiting fullscreen
  useEffect(() => {
    if (!isFullscreen) {
      drawModeRef.current = false;
      setDrawMode(false);
      // Stop any in-progress stroke
      isDrawingRef.current = false;
      currentPointsRef.current = [];
      updateMyPresence({ currentStroke: null });
    }
  }, [isFullscreen, updateMyPresence]);

  // Clear canvas strokes on slide change
  useEffect(() => {
    fadingStrokesRef.current = [];
    currentPointsRef.current = [];
    updateMyPresence({ currentStroke: null });
  }, [activeSlide, updateMyPresence]);

  // Receive completed strokes from other clients
  // Note: Liveblocks does NOT deliver broadcasts back to sender — endDraw pushes locally
  useEventListener(({ event }) => {
    if (event.type !== 'STROKE_DONE') return;
    fadingStrokesRef.current.push({
      points: event.points,
      color: event.color,
      startedAt: Date.now(),
    });
  });

  // Resize canvas to fill container
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      const { width, height } = canvas.getBoundingClientRect();
      canvas.width = width;
      canvas.height = height;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  // RAF render loop — runs once, reads all state from refs
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let rafId;

    const render = () => {
      const ctx = canvas.getContext('2d');
      const w = canvas.width, h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const now = Date.now();

      // Others' in-progress strokes
      for (const other of othersRef.current) {
        const s = other.presence?.currentStroke;
        if (!s?.points?.length) continue;
        const otherColor = getUserColor(other.presence?.name);
        drawStroke(ctx, s.points, otherColor, 1, w, h);
      }

      // Own in-progress stroke
      if (currentPointsRef.current.length >= 2) {
        drawStroke(ctx, currentPointsRef.current, color, 1, w, h);
      }

      // Fading completed strokes
      fadingStrokesRef.current = fadingStrokesRef.current.filter(({ points, color: c, startedAt }) => {
        const age = now - startedAt;
        if (age >= FADE_DELAY + FADE_DURATION) return false;
        const alpha = Math.max(0, 1 - Math.max(0, age - FADE_DELAY) / FADE_DURATION);
        drawStroke(ctx, points, c, alpha, w, h);
        return true;
      });

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [color]); // color is stable (derived from userName)

  const getPoint = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
    };
  };

  const startDraw = (e) => {
    if (!drawModeRef.current) return;
    isDrawingRef.current = true;
    currentPointsRef.current = [getPoint(e)];
  };

  const onMouseMove = (e) => {
    if (!isDrawingRef.current) return;
    currentPointsRef.current.push(getPoint(e));
    // Throttle: broadcast presence every 2nd point
    if (currentPointsRef.current.length % 2 === 0) {
      updateMyPresence({ currentStroke: { points: currentPointsRef.current, color } });
    }
  };

  const endDraw = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const pts = currentPointsRef.current;
    if (pts.length >= 2) {
      // Broadcast to others; push locally since Liveblocks does NOT deliver back to sender
      broadcastEvent({ type: 'STROKE_DONE', points: pts, color });
      fadingStrokesRef.current.push({ points: pts, color, startedAt: Date.now() });
    }
    currentPointsRef.current = [];
    updateMyPresence({ currentStroke: null });
  };

  const toggleDraw = () => {
    const next = !drawModeRef.current;
    drawModeRef.current = next;
    setDrawMode(next);
  };

  return (
    <>
      <canvas
        ref={canvasRef}
        onMouseDown={startDraw}
        onMouseMove={onMouseMove}
        onMouseUp={endDraw}
        onMouseLeave={endDraw}
        style={{
          position: 'absolute', inset: 0, width: '100%', height: '100%',
          // Only capture pointer events in fullscreen draw mode to avoid blocking slide interaction
          pointerEvents: drawMode && isFullscreen ? 'auto' : 'none',
          cursor: drawMode ? 'crosshair' : 'default',
        }}
      />
      {isFullscreen && (
        <DrawToggleBtn active={drawMode} color={color} onClick={toggleDraw} />
      )}
    </>
  );
}

function DrawToggleBtn({ active, color, onClick }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      title={active ? 'Stop drawing' : 'Draw'}
      style={{
        position: 'absolute', bottom: 20, right: 20, zIndex: 9999,
        width: 36, height: 36, borderRadius: 9,
        background: active
          ? color
          : hov ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.1)',
        border: active ? 'none' : '1px solid rgba(255,255,255,0.12)',
        color: active ? '#fff' : 'rgba(255,255,255,0.75)',
        cursor: 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        transform: pressed ? 'scale(0.93)' : 'scale(1)',
        transition: 'background 160ms cubic-bezier(0.32,0.72,0,1), transform 140ms cubic-bezier(0.32,0.72,0,1), border-color 160ms cubic-bezier(0.32,0.72,0,1)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
      }}
    >
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
        <path d="M11.5 2.5a1.414 1.414 0 0 1 2 2L5 13H3v-2L11.5 2.5Z" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    </button>
  );
}
