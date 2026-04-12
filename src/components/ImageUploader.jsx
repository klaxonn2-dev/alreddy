import { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '../lib/supabase';
import { t } from '../tokens';

const DISPLAY = 280; // crop preview size px
const OUTPUT  = 480; // saved image size px

export default function ImageUploader({ currentUrl, storagePath, onSave, shape = 'circle', size = 72, label }) {
  const [preview,   setPreview]   = useState(currentUrl || null);
  const [uploading, setUploading] = useState(false);
  const [cropFile,  setCropFile]  = useState(null);
  const [hov,       setHov]       = useState(false);
  const [error,     setError]     = useState('');
  const inputRef = useRef(null);

  const width  = Array.isArray(size) ? size[0] : size;
  const height = Array.isArray(size) ? size[1] : size;
  const radius = shape === 'circle' ? '50%' : t.r['2xl'];

  const pickFile = (file) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { setError('Max 10 MB'); return; }
    setError('');
    setCropFile(file);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleCropDone = async (blob) => {
    setCropFile(null);
    setUploading(true);
    const path = `${storagePath}.jpg`;
    const { error: upErr } = await supabase.storage
      .from('images')
      .upload(path, blob, { upsert: true, contentType: 'image/jpeg' });
    if (upErr) { setError(upErr.message); setUploading(false); return; }
    const { data: { publicUrl } } = supabase.storage.from('images').getPublicUrl(path);
    const url = `${publicUrl}?t=${Date.now()}`;
    setPreview(url);
    onSave(url);
    setUploading(false);
  };

  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start' }}>
        <div
          onClick={() => !uploading && inputRef.current?.click()}
          onMouseEnter={() => setHov(true)}
          onMouseLeave={() => setHov(false)}
          style={{
            width, height, borderRadius: radius,
            background: preview ? 'transparent' : t.surface3,
            border: `1.5px dashed ${hov && !uploading ? t.accent : t.border}`,
            overflow: 'hidden', cursor: uploading ? 'default' : 'pointer',
            position: 'relative', flexShrink: 0,
            transition: 'border-color 200ms ease',
          }}
        >
          {preview && <img src={preview} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />}

          {!preview && !uploading && (
            <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={t.textMuted} strokeWidth="1.5">
                <rect x="3" y="3" width="18" height="18" rx="3"/>
                <circle cx="8.5" cy="8.5" r="1.5"/>
                <path d="M21 15l-5-5L5 21"/>
              </svg>
              <span style={{ fontSize: 10, color: t.textMuted }}>Upload</span>
            </div>
          )}

          {preview && hov && !uploading && (
            <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: '#fff', fontFamily: t.font }}>Change</span>
            </div>
          )}

          {uploading && (
            <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
              <div style={{ width: 18, height: 18, borderRadius: '50%', border: `2px solid ${t.border}`, borderTopColor: t.accent, animation: 'spin 0.7s linear infinite' }} />
            </div>
          )}
        </div>

        {label && <span style={{ fontSize: 11, color: t.textMuted }}>{label}</span>}
        {error  && <span style={{ fontSize: 11, color: '#f56565' }}>{error}</span>}

        <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif"
          style={{ display: 'none' }} onChange={e => pickFile(e.target.files?.[0])} />
      </div>

      {cropFile && (
        <CropModal
          file={cropFile}
          shape={shape}
          onConfirm={handleCropDone}
          onCancel={() => setCropFile(null)}
        />
      )}
    </>
  );
}

/* ─── Crop modal ─────────────────────────────────────────────── */
function CropModal({ file, shape, onConfirm, onCancel }) {
  const canvasRef = useRef(null);
  const imgRef    = useRef(null);
  const dragRef   = useRef(null);
  const [loaded, setLoaded] = useState(false);
  const [scale,  setScale]  = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [cursor, setCursor] = useState('grab');

  const imageUrl = useMemo(() => URL.createObjectURL(file), [file]);
  useEffect(() => () => URL.revokeObjectURL(imageUrl), [imageUrl]);

  // Load image
  useEffect(() => {
    const img = new Image();
    img.onload = () => { imgRef.current = img; setLoaded(true); };
    img.src = imageUrl;
  }, [imageUrl]);

  // Non-passive wheel on canvas
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const handler = (e) => {
      e.preventDefault();
      setScale(prev => clampScale(prev + (e.deltaY > 0 ? -0.08 : 0.08)));
    };
    el.addEventListener('wheel', handler, { passive: false });
    return () => el.removeEventListener('wheel', handler);
  }, []);

  // Global mouse move/up
  useEffect(() => {
    const onMove = (e) => {
      if (!dragRef.current) return;
      setOffset({
        x: dragRef.current.ox + e.clientX - dragRef.current.sx,
        y: dragRef.current.oy + e.clientY - dragRef.current.sy,
      });
    };
    const onUp = () => { dragRef.current = null; setCursor('grab'); };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
  }, []);

  // Redraw preview
  useEffect(() => {
    if (!loaded || !canvasRef.current || !imgRef.current) return;
    drawToCanvas(canvasRef.current, imgRef.current, scale, offset, shape, DISPLAY, DISPLAY);
  }, [loaded, scale, offset, shape]);

  const handleMouseDown = (e) => {
    dragRef.current = { sx: e.clientX, sy: e.clientY, ox: offset.x, oy: offset.y };
    setCursor('grabbing');
  };

  const handleConfirm = () => {
    const out = document.createElement('canvas');
    out.width = out.height = OUTPUT;
    drawToCanvas(out, imgRef.current, scale, offset, shape, DISPLAY, OUTPUT);
    out.toBlob(blob => onConfirm(blob), 'image/jpeg', 0.92);
  };

  return createPortal(
    <>
      <div onClick={onCancel} style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(0,0,0,0.75)' }} />
      <div style={{
        position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%,-50%)',
        zIndex: 201, width: DISPLAY + 80,
        background: t.surface1, border: `1px solid ${t.border}`,
        borderRadius: t.r['2xl'], padding: '24px',
        fontFamily: t.font, display: 'flex', flexDirection: 'column', gap: 16,
      }}>
        <h3 style={{ fontSize: 15, fontWeight: 700, color: t.text, margin: 0 }}>Crop image</h3>

        {/* Canvas */}
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <div style={{
            borderRadius: shape === 'circle' ? '50%' : t.r['2xl'],
            overflow: 'hidden',
            border: `1px solid ${t.border}`,
            cursor,
            userSelect: 'none',
          }}>
            <canvas
              ref={canvasRef}
              width={DISPLAY} height={DISPLAY}
              onMouseDown={handleMouseDown}
            />
          </div>
        </div>

        <p style={{ fontSize: 11, color: t.textMuted, margin: 0, textAlign: 'center' }}>
          Drag to move · scroll or slider to zoom
        </p>

        {/* Zoom slider */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 13, color: t.textMuted }}>–</span>
          <input
            type="range" min="10" max="400" value={Math.round(scale * 100)}
            onChange={e => setScale(clampScale(e.target.value / 100))}
            style={{ flex: 1, accentColor: t.accent, cursor: 'pointer', outline: 'none', border: 'none', background: 'transparent' }}
          />
          <span style={{ fontSize: 13, color: t.textMuted }}>+</span>
        </div>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <Btn ghost onClick={onCancel}>Cancel</Btn>
          <Btn onClick={handleConfirm} disabled={!loaded}>Apply</Btn>
        </div>
      </div>
    </>,
    document.body
  );
}

/* ─── Helpers ────────────────────────────────────────────────── */
function clampScale(s) { return Math.max(0.1, Math.min(4, s)); }

function drawToCanvas(canvas, img, scale, offset, shape, displaySize, outputSize) {
  const ctx = canvas.getContext('2d');
  const W = outputSize;
  ctx.clearRect(0, 0, W, W);
  ctx.fillStyle = '#1a1a1a';
  ctx.fillRect(0, 0, W, W);
  ctx.save();

  if (shape === 'circle') {
    ctx.beginPath();
    ctx.arc(W / 2, W / 2, W / 2, 0, Math.PI * 2);
    ctx.clip();
  }

  const ratio      = W / displaySize;
  const fitScale   = Math.max(displaySize / img.naturalWidth, displaySize / img.naturalHeight);
  const totalScale = fitScale * scale;
  const sw = img.naturalWidth  * totalScale * ratio;
  const sh = img.naturalHeight * totalScale * ratio;
  const maxX = Math.max(0, (sw - W) / 2);
  const maxY = Math.max(0, (sh - W) / 2);
  const ox   = Math.max(-maxX, Math.min(maxX, offset.x * ratio));
  const oy   = Math.max(-maxY, Math.min(maxY, offset.y * ratio));

  ctx.drawImage(img, (W - sw) / 2 + ox, (W - sh) / 2 + oy, sw, sh);
  ctx.restore();
}

function Btn({ children, onClick, disabled, ghost }) {
  const [hov, setHov]       = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <button
      onClick={onClick} disabled={disabled}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => { if (!disabled) setPressed(true); }}
      onMouseUp={() => setPressed(false)}
      style={{
        padding: '8px 18px',
        background: ghost
          ? (hov ? t.surface2 : 'transparent')
          : (disabled ? t.surface3 : hov ? t.accentHover : t.accent),
        color: ghost ? t.textSub : (disabled ? t.textMuted : '#000'),
        border: ghost ? `1px solid ${hov ? t.borderHover : t.border}` : 'none',
        borderRadius: t.r.lg, fontSize: 13, fontWeight: 600,
        fontFamily: t.font, cursor: disabled ? 'default' : 'pointer',
        transform: pressed && !disabled ? 'scale(0.97)' : 'scale(1)',
        transition: t.trans,
      }}
    >
      {children}
    </button>
  );
}
