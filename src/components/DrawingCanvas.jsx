import { useRef, useEffect, useCallback, useState } from 'react';
import { useStorage, useMutation } from '../liveblocks.config';

export default function DrawingCanvas({ activeSlide, isPresenter }) {
  const canvasRef = useRef(null);
  const isDrawingRef = useRef(false);
  const currentPointsRef = useRef([]);
  const [drawMode, setDrawMode] = useState(false);

  const strokes = useStorage((root) => root.strokes);

  const addStroke = useMutation(({ storage }, stroke) => {
    storage.get('strokes').push(stroke);
  }, []);

  const clearStrokes = useMutation(({ storage }) => {
    storage.get('strokes').clear();
  }, []);

  // Re-render all strokes when storage changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !strokes) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    strokes
      .filter((s) => s.slideIndex === activeSlide)
      .forEach((stroke) => {
        if (stroke.points.length < 2) return;
        ctx.beginPath();
        ctx.strokeStyle = stroke.color;
        ctx.lineWidth = stroke.width;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.moveTo(stroke.points[0].x * canvas.width, stroke.points[0].y * canvas.height);
        for (let i = 1; i < stroke.points.length; i++) {
          ctx.lineTo(stroke.points[i].x * canvas.width, stroke.points[i].y * canvas.height);
        }
        ctx.stroke();
      });
  }, [strokes, activeSlide]);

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

  const getPoint = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
    };
  };

  const startDraw = useCallback((e) => {
    if (!drawMode || !isPresenter) return;
    isDrawingRef.current = true;
    currentPointsRef.current = [getPoint(e)];
  }, [drawMode, isPresenter]);

  const draw = useCallback((e) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const point = getPoint(e);
    const pts = currentPointsRef.current;
    currentPointsRef.current.push(point);

    // Preview locally
    if (pts.length >= 1) {
      ctx.beginPath();
      ctx.strokeStyle = '#FF6B9D';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.moveTo(pts[pts.length - 1].x * canvas.width, pts[pts.length - 1].y * canvas.height);
      ctx.lineTo(point.x * canvas.width, point.y * canvas.height);
      ctx.stroke();
    }
  }, []);

  const endDraw = useCallback(() => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const pts = currentPointsRef.current;
    if (pts.length > 1) {
      addStroke({
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        points: pts,
        color: '#FF6B9D',
        width: 3,
        slideIndex: activeSlide,
      });
    }
    currentPointsRef.current = [];
  }, [addStroke, activeSlide]);

  return (
    <>
      <canvas
        ref={canvasRef}
        onMouseDown={startDraw}
        onMouseMove={draw}
        onMouseUp={endDraw}
        onMouseLeave={endDraw}
        style={{
          position: 'absolute', inset: 0, width: '100%', height: '100%',
          pointerEvents: drawMode && isPresenter ? 'auto' : 'none',
          cursor: drawMode && isPresenter ? 'crosshair' : 'default',
        }}
      />
      {isPresenter && (
        <div style={{
          position: 'absolute', bottom: 16, right: 16,
          display: 'flex', gap: 8, zIndex: 10,
        }}>
          <button
            onClick={() => setDrawMode((d) => !d)}
            style={{
              padding: '6px 14px', border: 'none', borderRadius: 6, fontSize: 13,
              background: drawMode ? '#FF6B9D' : '#2a2a2a',
              color: drawMode ? '#fff' : '#888', cursor: 'pointer',
            }}
          >
            ✏️ {drawMode ? 'Drawing' : 'Draw'}
          </button>
          <button
            onClick={clearStrokes}
            style={{
              padding: '6px 14px', border: 'none', borderRadius: 6,
              background: '#2a2a2a', color: '#666', cursor: 'pointer', fontSize: 13,
            }}
          >
            Clear
          </button>
        </div>
      )}
    </>
  );
}
