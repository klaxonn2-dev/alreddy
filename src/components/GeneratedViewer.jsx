import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { t } from '../tokens';
import LogoMark from './LogoMark';

// Compute iframe scale so 1440×810 content fits the viewer container.
// Mirrors the container's maxWidth CSS: min(heightBased * 16/9, viewportWidth - padding).
function computeScale(isFullscreen) {
  if (isFullscreen) return Math.min(window.innerWidth / 1440, window.innerHeight / 810);
  const topBar = 52, pad = 48;
  const widthFromHeight = (window.innerHeight - topBar - pad) * 16 / 9;
  return Math.min(widthFromHeight, window.innerWidth - pad) / 1440;
}

// Build a self-contained HTML document for the deck.
// Loads slide-templates.js and slide-styles.css from the origin,
// then renders all slides with keyboard-driven + postMessage navigation.
function buildDeckHtml(slides, accent) {
  const origin = window.location.origin;
  const slidesJson = JSON.stringify(slides);
  const accentJson = JSON.stringify(accent || 'coral');

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=1440">
  <link rel="stylesheet" href="${origin}/slide-styles.css">
  <script src="${origin}/slide-templates.js"><\/script>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 1440px; height: 810px; overflow: hidden; background: #1C1823; }
    section.slide { display: none; width: 1440px; height: 810px; position: absolute; top: 0; left: 0; }
    section.slide.active { display: flex; }
  </style>
</head>
<body>
<script>
  var SLIDES = ${slidesJson};
  var ACCENT = ${accentJson};
  var current = 0;

  function show(i) {
    var all = document.querySelectorAll('section.slide');
    if (!all.length) return;
    current = Math.max(0, Math.min(i, all.length - 1));
    all.forEach(function(s, idx) { s.classList.toggle('active', idx === current); });
    window.parent.postMessage({ type: 'slideChanged', current: current }, '*');
  }

  window.addEventListener('message', function(e) {
    if (!e.data) return;
    if (e.data.type === 'goTo')   show(e.data.index);
    if (e.data.type === 'getInfo') {
      var count = document.querySelectorAll('section.slide').length;
      window.parent.postMessage({ type: 'deckInfo', count: count }, '*');
    }
  });

  document.addEventListener('DOMContentLoaded', function() {
    SLIDES.forEach(function(s) {
      try {
        var fn = SlideTemplates[s.slide_type];
        if (fn) document.body.insertAdjacentHTML('beforeend', fn(s.data, ACCENT));
        else console.warn('Unknown slide type:', s.slide_type);
      } catch(err) {
        console.warn('Error rendering slide', s.slide_type, err);
      }
    });
    show(0);
    setTimeout(function() {
      var count = document.querySelectorAll('section.slide').length;
      window.parent.postMessage({ type: 'deckInfo', count: count }, '*');
    }, 60);
  });
<\/script>
</body>
</html>`;
}

export default function GeneratedViewer() {
  const { slug } = useParams();
  const navigate = useNavigate();

  const [deck, setDeck] = useState(null);
  const [slides, setSlides] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [slideCount, setSlideCount] = useState(0);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const iframeRef = useRef(null);
  const containerRef = useRef(null);
  const [scale, setScale] = useState(() => computeScale(false));

  // Fetch deck + slides
  useEffect(() => {
    if (!slug) return;
    async function load() {
      const { data: deckData, error: de } = await supabase
        .from('decks')
        .select('id, slug, title, tagline, accent, date')
        .eq('slug', slug)
        .single();

      if (de || !deckData) { setError('Deck not found.'); setLoading(false); return; }
      setDeck(deckData);

      const { data: slidesData, error: se } = await supabase
        .from('slides')
        .select('id, position, slide_type, data')
        .eq('deck_id', deckData.id)
        .order('position', { ascending: true });

      if (se) { setError('Could not load slides.'); setLoading(false); return; }
      setSlides(slidesData || []);
      setLoading(false);
    }
    load();
  }, [slug]);

  // Receive messages from iframe
  useEffect(() => {
    const handler = (e) => {
      if (e.data?.type === 'deckInfo') setSlideCount(e.data.count || 0);
      if (e.data?.type === 'slideChanged') setCurrentSlide(e.data.current ?? 0);
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, []);

  // Request deck info after iframe loads
  const handleIframeLoad = useCallback(() => {
    setTimeout(() => {
      iframeRef.current?.contentWindow?.postMessage({ type: 'getInfo' }, '*');
    }, 80);
  }, []);

  const goTo = useCallback((i) => {
    iframeRef.current?.contentWindow?.postMessage({ type: 'goTo', index: i }, '*');
  }, []);

  const prev = useCallback(() => goTo(currentSlide - 1), [goTo, currentSlide]);
  const next = useCallback(() => goTo(currentSlide + 1), [goTo, currentSlide]);

  // Keyboard navigation
  useEffect(() => {
    const handler = (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); next(); }
      if (e.key === 'ArrowLeft'  || e.key === 'ArrowUp')   { e.preventDefault(); prev(); }
      if (e.key === 'Escape' && isFullscreen) setIsFullscreen(false);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [next, prev, isFullscreen]);

  // Fullscreen
  useEffect(() => {
    if (isFullscreen) {
      containerRef.current?.requestFullscreen?.().catch(() => {});
    } else {
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    }
  }, [isFullscreen]);

  useEffect(() => {
    const handler = () => {
      if (!document.fullscreenElement) setIsFullscreen(false);
    };
    document.addEventListener('fullscreenchange', handler);
    return () => document.removeEventListener('fullscreenchange', handler);
  }, []);

  // Recompute scale on window resize and fullscreen toggle
  useEffect(() => {
    const onResize = () => setScale(computeScale(isFullscreen));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [isFullscreen]);

  useEffect(() => {
    setScale(computeScale(isFullscreen));
  }, [isFullscreen]);

  if (loading) return <LoadingScreen />;
  if (error) return <ErrorScreen message={error} onBack={() => navigate(-1)} />;

  const srcdoc = buildDeckHtml(slides, deck.accent);
  const canPrev = currentSlide > 0;
  const canNext = currentSlide < slideCount - 1;

  return (
    <div
      ref={containerRef}
      style={{
        minHeight: '100dvh', background: '#0d0d0d',
        display: 'flex', flexDirection: 'column', fontFamily: t.font,
      }}
    >
      {/* Top bar */}
      {!isFullscreen && (
        <div style={{
          height: 52, padding: '0 20px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          borderBottom: `1px solid ${t.border}`, flexShrink: 0,
          background: t.surface1,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <button
              onClick={() => navigate(-1)}
              style={{
                background: 'none', border: 'none', cursor: 'pointer',
                color: t.textMuted, fontSize: 13, fontFamily: t.font,
                display: 'flex', alignItems: 'center', gap: 6, padding: '4px 0',
              }}
            >
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M9 2L4 7L9 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              Back
            </button>
            <div style={{ width: 1, height: 16, background: t.border }} />
            <LogoMark size={16} />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: t.text, letterSpacing: '-0.02em' }}>
              {deck.title}
            </span>
            {slideCount > 0 && (
              <span style={{ fontSize: 10, color: t.textMuted }}>
                {currentSlide + 1} / {slideCount}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <NavBtn onClick={prev} disabled={!canPrev} title="Previous (←)">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M9 2L4 7L9 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </NavBtn>
            <NavBtn onClick={next} disabled={!canNext} title="Next (→)">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M5 2L10 7L5 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </NavBtn>
            <NavBtn onClick={() => setIsFullscreen(true)} title="Fullscreen">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M2 5V2H5M9 2H12V5M12 9V12H9M5 12H2V9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </NavBtn>
          </div>
        </div>
      )}

      {/* Slide area */}
      <div style={{
        flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: isFullscreen ? 0 : '24px',
        position: 'relative',
      }}>
        <div
          style={{
            width: '100%', maxWidth: isFullscreen ? '100%' : 'min(calc((100dvh - 52px - 48px) * 16/9), 100%)',
            aspectRatio: '16/9',
            position: 'relative',
            borderRadius: isFullscreen ? 0 : 16,
            overflow: 'hidden',
            boxShadow: isFullscreen ? 'none' : '0 24px 80px rgba(0,0,0,0.7)',
          }}
        >
          <iframe
            ref={iframeRef}
            srcdoc={srcdoc}
            onLoad={handleIframeLoad}
            style={{
              width: 1440, height: 810, border: 'none', display: 'block',
              transform: `scale(${scale})`, transformOrigin: 'top left',
            }}
            title={deck.title}
            sandbox="allow-scripts allow-same-origin"
          />
          {/* Click zones for prev/next */}
          {!isFullscreen && (
            <>
              <div
                onClick={prev}
                style={{
                  position: 'absolute', left: 0, top: 0, bottom: 0, width: '20%',
                  cursor: canPrev ? 'pointer' : 'default', zIndex: 2,
                }}
              />
              <div
                onClick={next}
                style={{
                  position: 'absolute', right: 0, top: 0, bottom: 0, width: '20%',
                  cursor: canNext ? 'pointer' : 'default', zIndex: 2,
                }}
              />
            </>
          )}
        </div>

        {/* Fullscreen exit button */}
        {isFullscreen && (
          <button
            onClick={() => setIsFullscreen(false)}
            style={{
              position: 'fixed', top: 16, right: 16, zIndex: 100,
              background: 'rgba(0,0,0,0.6)', border: `1px solid rgba(255,255,255,0.15)`,
              borderRadius: 8, color: '#fff', cursor: 'pointer', padding: '6px 10px',
              fontSize: 11, fontFamily: t.font, backdropFilter: 'blur(8px)',
            }}
          >
            Esc
          </button>
        )}
      </div>

      {/* Bottom slide dots */}
      {!isFullscreen && slideCount > 1 && (
        <div style={{
          height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center',
          gap: 6, paddingBottom: 8, flexShrink: 0,
        }}>
          {Array.from({ length: Math.min(slideCount, 20) }).map((_, i) => (
            <button
              key={i}
              onClick={() => goTo(i)}
              style={{
                width: i === currentSlide ? 16 : 6,
                height: 6,
                borderRadius: 3,
                background: i === currentSlide ? t.accent : t.surface3,
                border: 'none', cursor: 'pointer', padding: 0,
                transition: 'width 200ms cubic-bezier(0.32,0.72,0,1), background 200ms cubic-bezier(0.32,0.72,0,1)',
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function NavBtn({ children, onClick, disabled, title }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => { if (!disabled) setPressed(true); }}
      onMouseUp={() => setPressed(false)}
      style={{
        width: 28, height: 28,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: hov && !disabled ? t.surface3 : 'transparent',
        border: `1px solid ${hov && !disabled ? t.borderHover : t.border}`,
        borderRadius: t.r.md, cursor: disabled ? 'default' : 'pointer',
        color: disabled ? t.textMuted : t.textSub,
        transform: pressed && !disabled ? 'scale(0.93)' : 'scale(1)',
        transition: t.trans,
        opacity: disabled ? 0.35 : 1,
      }}
    >
      {children}
    </button>
  );
}

function LoadingScreen() {
  return (
    <div style={{
      minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: '#0d0d0d', fontFamily: t.font,
    }}>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <div style={{
        width: 20, height: 20, borderRadius: '50%',
        border: `1.5px solid ${t.border}`, borderTopColor: t.accent,
        animation: 'spin 0.7s linear infinite',
      }} />
    </div>
  );
}

function ErrorScreen({ message, onBack }) {
  return (
    <div style={{
      minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      flexDirection: 'column', gap: 16, background: '#0d0d0d', fontFamily: t.font,
    }}>
      <p style={{ color: t.textMuted, fontSize: 14 }}>{message}</p>
      <button
        onClick={onBack}
        style={{
          background: t.surface2, border: `1px solid ${t.border}`, borderRadius: t.r.lg,
          color: t.text, fontSize: 13, padding: '8px 16px', cursor: 'pointer', fontFamily: t.font,
        }}
      >
        Go back
      </button>
    </div>
  );
}
