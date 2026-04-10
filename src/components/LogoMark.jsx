import { t } from '../tokens';

export default function LogoMark({ size = 20, onClick }) {
  const fontSize = Math.round(size * 0.9);
  return (
    <span
      onClick={onClick}
      style={{
        fontSize,
        fontWeight: 700,
        fontFamily: t.font,
        color: t.text,
        letterSpacing: '-0.03em',
        cursor: onClick ? 'pointer' : 'default',
        userSelect: 'none',
        lineHeight: 1,
      }}
    >
      Alreddy
    </span>
  );
}
