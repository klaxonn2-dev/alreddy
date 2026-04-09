import { useState, useRef, useCallback, useEffect } from 'react';
import { useStorage, useMutation, useSelf, useUpdateMyPresence } from '../liveblocks.config';
import { t } from '../tokens';
import SlideFrame from './SlideFrame';
import Thumbnails from './Thumbnails';
import PresenceBar from './PresenceBar';
import CursorOverlay from './CursorOverlay';
import DrawingCanvas from './DrawingCanvas';

export default function Viewer({ slug, user }) {
  const [slideCount, setSlideCount] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const containerRef = useRef(null);
  const frameRef = useRef(null);

  const currentSlide = useStorage((root) => root.currentSlide);
  const presenterId = useStorage((root) => root.presenterId);
  const self = useSelf();
  const isPresenter = self?.id === presenterId;
  const updateMyPresence = useUpdateMyPresence();

  const goToSlide = useMutation(({ storage }, index) => {
    storage.set('currentSlide', index);
  }, []);

  const takeControl = useMutation(({ storage }) => {
    storage.set('presenterId', user.id);
  }, [user.id]);

  useEffect(() => {
    if (currentSlide !== null && currentSlide !== undefined) {
      frameRef.current?.goTo(currentSlide);
    }
  }, [currentSlide]);

  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen();
    } else {
      document.exitFullscreen();
    }
  }, []);

  const handleSlideChange = useCallback((idx) => {
    if (isPresenter) goToSlide(idx);
  }, [isPresenter, goToSlide]);

  const handleMouseMove = useCallback((e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    updateMyPresence({
      cursor: {
        x: (e.clientX - rect.left) / rect.width,
        y: (e.clientY - rect.top) / rect.height,
      },
    });
  }, [updateMyPresence]);

  const handleMouseLeave = useCallback(() => {
    updateMyPresence({ cursor: null });
  }, [updateMyPresence]);

  const handleSelect = useCallback((idx) => {
    if (!isPresenter) return;
    goToSlide(idx);
  }, [isPresenter, goToSlide]);

  const active = currentSlide ?? 0;
  const total = slideCount;

  return (
    <div
      ref={containerRef}
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100dvh',
        background: '#0a0a0a',
        fontFamily: t.font,
        overflow: 'hidden',
      }}
    >
      {/* Top bar — glassmorphism, hidden in fullscreen */}
      {!isFullscreen && (
        <div style={{
          height: 52,
          background: 'rgba(13,13,13,0.80)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          borderBottom: `1px solid ${t.border}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 16px',
          flexShrink: 0,
          gap: 12,
          zIndex: 10,
        }}>
          {/* Left: back + slug */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            <BackButton />
            <div style={{
              width: 1,
              height: 16,
              background: t.border,
              flexShrink: 0,
            }} />
            <span style={{
              fontSize: 12,
              color: t.textMuted,
              fontWeight: 500,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}>
              {slug}
            </span>
          </div>

          {/* Center: slide counter + presence */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexShrink: 0 }}>
            <span style={{
              fontSize: 12,
              color: t.textMuted,
              fontVariantNumeric: 'tabular-nums',
              fontWeight: 500,
            }}>
              {active + 1} / {total}
            </span>
            <PresenceBar />
          </div>

          {/* Right: controls */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            {!isPresenter && (
              <TopBarButton onClick={takeControl} accent>
                Take control
              </TopBarButton>
            )}
            <TopBarButton onClick={toggleFullscreen} icon>
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M1 5V1.5A.5.5 0 0 1 1.5 1H5M9 1h3.5a.5.5 0 0 1 .5.5V5M13 9v3.5a.5.5 0 0 1-.5.5H9M5 13H1.5a.5.5 0 0 1-.5-.5V9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
              </svg>
            </TopBarButton>
          </div>
        </div>
      )}

      {/* Main */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        {!isFullscreen && (
          <Thumbnails
            slideCount={slideCount}
            activeSlide={active}
            onSelect={handleSelect}
          />
        )}
        <div
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          style={{ flex: 1, position: 'relative', overflow: 'hidden' }}
        >
          <SlideFrame
            ref={frameRef}
            slug={slug}
            onSlideChange={handleSlideChange}
            onDeckInfo={setSlideCount}
          />
          <CursorOverlay />
          <DrawingCanvas activeSlide={active} isPresenter={isPresenter} />

          {/* Fullscreen exit */}
          {isFullscreen && (
            <button
              onClick={toggleFullscreen}
              style={{
                position: 'absolute',
                top: 16,
                right: 16,
                zIndex: 20,
                padding: '6px 12px',
                background: 'rgba(0,0,0,0.55)',
                backdropFilter: 'blur(8px)',
                color: 'rgba(255,255,255,0.7)',
                border: '1px solid rgba(255,255,255,0.1)',
                borderRadius: t.r.md,
                cursor: 'pointer',
                fontSize: 12,
                fontFamily: t.font,
                fontWeight: 500,
                transition: t.trans,
              }}
            >
              Exit
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function BackButton() {
  const [hovered, setHovered] = useState(false);

  const handleBack = () => {
    window.history.back();
  };

  return (
    <button
      onClick={handleBack}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      title="Back to decks"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 28,
        height: 28,
        borderRadius: t.r.md,
        background: hovered ? t.surface2 : 'transparent',
        border: `1px solid ${hovered ? t.border : 'transparent'}`,
        cursor: 'pointer',
        color: hovered ? t.textSub : t.textMuted,
        transition: t.trans,
        flexShrink: 0,
      }}
    >
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
        <path d="M9 11L5 7L9 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    </button>
  );
}

function TopBarButton({ children, onClick, accent = false, icon = false }) {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);

  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => { setHovered(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        padding: icon ? '5px 8px' : '5px 12px',
        background: accent
          ? (hovered ? t.accent : 'rgba(155,143,255,0.15)')
          : (hovered ? t.surface3 : t.surface2),
        color: accent ? (hovered ? '#fff' : t.accent) : t.textSub,
        border: `1px solid ${accent ? (hovered ? t.accent : 'rgba(155,143,255,0.25)') : t.border}`,
        borderRadius: t.r.md,
        cursor: 'pointer',
        fontSize: 12,
        fontFamily: t.font,
        fontWeight: 500,
        transform: pressed ? 'scale(0.96)' : 'scale(1)',
        transition: t.trans,
        whiteSpace: 'nowrap',
      }}
    >
      {children}
    </button>
  );
}
