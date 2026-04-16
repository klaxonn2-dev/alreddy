import { useState } from 'react';
import { t } from '../tokens';

export default function LogoMark({ size = 20, onClick }) {
  const [hov, setHov] = useState(false);
  const fontSize = Math.round(size * 0.9);
  return (
    <span
      onClick={onClick}
      onMouseEnter={() => { if (onClick) setHov(true); }}
      onMouseLeave={() => setHov(false)}
      style={{
        fontSize,
        fontWeight: 700,
        fontFamily: t.font,
        color: t.text,
        letterSpacing: '-0.03em',
        cursor: onClick ? 'pointer' : 'default',
        userSelect: 'none',
        lineHeight: 1,
        opacity: hov ? 0.6 : 1,
        transition: 'opacity 150ms ease',
      }}
    >
      Alreddy
    </span>
  );
}
