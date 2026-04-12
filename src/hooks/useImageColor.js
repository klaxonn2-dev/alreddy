import { useState, useEffect } from 'react';

/**
 * Extracts the most vibrant (highest saturation) opaque pixel from an image.
 * Falls back to the average opaque color if no vibrant pixel is found.
 * Returns a CSS rgb string like "255,100,50" (without the rgb() wrapper),
 * or null when the URL is empty or CORS blocks canvas access.
 */
export function useImageColor(url) {
  const [color, setColor] = useState(null);

  useEffect(() => {
    if (!url) { setColor(null); return; }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      if (cancelled) return;
      try {
        const SIZE = 12;
        const canvas = document.createElement('canvas');
        canvas.width = SIZE;
        canvas.height = SIZE;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, SIZE, SIZE);
        const d = ctx.getImageData(0, 0, SIZE, SIZE).data;

        let maxSat = 0, vr = 0, vg = 0, vb = 0;
        let rSum = 0, gSum = 0, bSum = 0, count = 0;

        for (let i = 0; i < d.length; i += 4) {
          const a = d[i + 3];
          if (a < 128) continue; // skip transparent
          const r = d[i], g = d[i + 1], b = d[i + 2];
          rSum += r; gSum += g; bSum += b; count++;
          const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
          const sat = mx === 0 ? 0 : (mx - mn) / mx;
          const bright = mx / 255;
          const score = sat * bright; // prefer saturated AND bright
          if (score > maxSat) { maxSat = score; vr = r; vg = g; vb = b; }
        }

        if (!cancelled) {
          if (maxSat > 0.15 && count > 0) {
            setColor(`${vr},${vg},${vb}`);
          } else if (count > 0) {
            setColor(`${Math.round(rSum / count)},${Math.round(gSum / count)},${Math.round(bSum / count)}`);
          } else {
            setColor(null);
          }
        }
      } catch {
        // CORS or security error — silently ignore
        if (!cancelled) setColor(null);
      }
    };

    img.onerror = () => { if (!cancelled) setColor(null); };
    img.src = url;

    return () => { cancelled = true; };
  }, [url]);

  return color;
}
