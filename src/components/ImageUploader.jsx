import { useState, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { t } from '../tokens';

/**
 * ImageUploader
 * Props:
 *   currentUrl   — existing image URL (or null)
 *   storagePath  — path in the 'images' bucket, e.g. "orgs/uuid/logo"
 *   onSave(url)  — called with the new public URL after upload
 *   shape        — 'circle' | 'rect'  (default 'circle')
 *   size         — px for circle; [w, h] tuple for rect
 *   label        — optional helper text shown below
 */
export default function ImageUploader({ currentUrl, storagePath, onSave, shape = 'circle', size = 72, label }) {
  const [preview, setPreview] = useState(currentUrl || null);
  const [uploading, setUploading] = useState(false);
  const [hov, setHov] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  const width  = Array.isArray(size) ? size[0] : size;
  const height = Array.isArray(size) ? size[1] : size;
  const radius = shape === 'circle' ? '50%' : t.r['2xl'];

  const handleFile = async (file) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { setError('Max 5 MB'); return; }
    setError('');
    setUploading(true);

    // show local preview immediately
    const reader = new FileReader();
    reader.onload = e => setPreview(e.target.result);
    reader.readAsDataURL(file);

    const ext = file.name.split('.').pop().toLowerCase();
    const path = `${storagePath}.${ext}`;
    const { error: upErr } = await supabase.storage
      .from('images')
      .upload(path, file, { upsert: true, contentType: file.type });

    if (upErr) { setError(upErr.message); setUploading(false); return; }

    const { data: { publicUrl } } = supabase.storage.from('images').getPublicUrl(path);
    // bust cache with a timestamp param
    const busted = `${publicUrl}?t=${Date.now()}`;
    setPreview(busted);
    onSave(busted);
    setUploading(false);
  };

  return (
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
        {/* Image */}
        {preview && (
          <img
            src={preview}
            alt=""
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        )}

        {/* Placeholder (no image) */}
        {!preview && !uploading && (
          <div style={{
            width: '100%', height: '100%',
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            gap: 4,
          }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={t.textMuted} strokeWidth="1.5">
              <rect x="3" y="3" width="18" height="18" rx="3"/>
              <circle cx="8.5" cy="8.5" r="1.5"/>
              <path d="M21 15l-5-5L5 21"/>
            </svg>
            <span style={{ fontSize: 10, color: t.textMuted }}>Upload</span>
          </div>
        )}

        {/* Hover overlay (has image) */}
        {preview && hov && !uploading && (
          <div style={{
            position: 'absolute', inset: 0,
            background: 'rgba(0,0,0,0.55)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <span style={{ fontSize: 11, fontWeight: 600, color: '#fff', fontFamily: t.font }}>Change</span>
          </div>
        )}

        {/* Upload spinner */}
        {uploading && (
          <div style={{
            position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
            <div style={{
              width: 18, height: 18, borderRadius: '50%',
              border: `2px solid ${t.border}`, borderTopColor: t.accent,
              animation: 'spin 0.7s linear infinite',
            }} />
          </div>
        )}
      </div>

      {label && <span style={{ fontSize: 11, color: t.textMuted }}>{label}</span>}
      {error  && <span style={{ fontSize: 11, color: '#f56565' }}>{error}</span>}

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        style={{ display: 'none' }}
        onChange={e => handleFile(e.target.files?.[0])}
      />
    </div>
  );
}
