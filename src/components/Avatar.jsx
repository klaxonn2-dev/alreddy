// src/components/Avatar.jsx
import { useState } from 'react';
import { User } from '@phosphor-icons/react';
import BoringAvatar from 'boring-avatars';
import { t, accentColors } from '../tokens';

const SIZES = {
  xs: { size: 20, fontSize: 8,  iconSize: 11, dot: 6  },
  sm: { size: 28, fontSize: 10, iconSize: 14, dot: 8  },
  md: { size: 36, fontSize: 13, iconSize: 18, dot: 10 },
  lg: { size: 48, fontSize: 16, iconSize: 24, dot: 12 },
  xl: { size: 64, fontSize: 20, iconSize: 32, dot: 14 },
};

const PALETTE = Object.values(accentColors);
const BORING_COLORS = ['#0f0e0d', '#e8620a', '#f5a623', '#e8c890', '#f8f0e0'];

function nameToColor(name) {
  if (!name) return null;
  let h = 0;
  for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h);
  return PALETTE[Math.abs(h) % PALETTE.length];
}

function initials(name) {
  if (!name) return '';
  const parts = name.trim().split(/\s+/);
  return parts.length >= 2
    ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
    : name.slice(0, 2).toUpperCase();
}

/**
 * Avatar
 *
 * src     — image URL (optional)
 * name    — full name for initials + color (optional)
 * size    — 'xs' | 'sm' | 'md' | 'lg' | 'xl'  (default: 'md')
 * variant — boring-avatars style (default: 'pixel')
 * online  — boolean status dot
 */
export default function Avatar({ src, name, size = 'md', variant = 'pixel', online }) {
  const [imgErr, setImgErr] = useState(false);
  const s = SIZES[size];
  const color = nameToColor(name);
  const showImg = src && !imgErr;
  const useBoring = !showImg && variant;

  const bg = showImg
    ? 'transparent'
    : useBoring
      ? 'transparent'
      : color ?? t.surface3;

  return (
    <div style={{ position: 'relative', display: 'inline-flex', flexShrink: 0 }}>
      <div style={{
        width: s.size,
        height: s.size,
        borderRadius: '50%',
        background: bg,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        flexShrink: 0,
        userSelect: 'none',
      }}>
        {showImg && (
          <img
            src={src}
            alt={name ?? ''}
            onError={() => setImgErr(true)}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        )}
        {useBoring && (
          <BoringAvatar
            size={s.size}
            name={name || 'anonymous'}
            variant={variant}
            colors={BORING_COLORS}
            square={false}
          />
        )}
        {!showImg && !useBoring && name && (
          <span style={{
            fontSize: s.fontSize,
            fontWeight: 700,
            fontFamily: t.font,
            color: '#fff',
            lineHeight: 1,
            mixBlendMode: 'normal',
          }}>
            {initials(name)}
          </span>
        )}
        {!showImg && !useBoring && !name && (
          <User size={s.iconSize} weight="bold" color={t.textMuted} />
        )}
      </div>

      {online != null && (
        <span style={{
          position: 'absolute',
          bottom: 0,
          right: 0,
          width: s.dot,
          height: s.dot,
          borderRadius: '50%',
          background: online ? '#4ade80' : t.surface3,
          border: `2px solid var(--bg)`,
        }} />
      )}
    </div>
  );
}
