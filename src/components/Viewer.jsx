import { useState, useRef, useCallback, useEffect } from 'react';
import { useStorage, useMutation, useSelf, useUpdateMyPresence } from '../liveblocks.config';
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

  // Liveblocks Storage — CRDT, auto-syncs across all clients in this room
  const currentSlide = useStorage((root) => root.currentSlide);
  const presenterId = useStorage((root) => root.presenterId);
  const self = useSelf();
  const isPresenter = self?.id === presenterId;
  const updateMyPresence = useUpdateMyPresence();

  // Mutations — write to Liveblocks Storage
  const goToSlide = useMutation(({ storage }, index) => {
    storage.set('currentSlide', index);
  }, []);

  const takeControl = useMutation(({ storage }) => {
    storage.set('presenterId', user.id);
  }, [user.id]);

  // When Storage currentSlide changes → tell iframe
  useEffect(() => {
    if (currentSlide !== null && currentSlide !== undefined) {
      frameRef.current?.goTo(currentSlide);
    }
  }, [currentSlide]);

  // Track browser fullscreen state
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen();
    } else {
      document.exitFullscreen();
    }
  }, []);

  // When iframe navigates locally (keyboard/swipe) and we're presenter → sync out
  const handleSlideChange = useCallback((idx) => {
    if (isPresenter) {
      goToSlide(idx);
    }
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

  // Only presenter can change slides via thumbnails
  const handleSelect = useCallback((idx) => {
    if (!isPresenter) return;
    goToSlide(idx);
  }, [isPresenter, goToSlide]);

  return (
    <div ref={containerRef} style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: '#111' }}>
      {/* Top bar — hidden in fullscreen */}
      {!isFullscreen && (
        <div style={{
          height: 48, background: '#1a1a1a', borderBottom: '1px solid #2a2a2a',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '0 16px', flexShrink: 0,
        }}>
          <span style={{ color: '#555', fontSize: 13 }}>{slug}</span>
          <PresenceBar />
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {!isPresenter && (
              <button
                onClick={takeControl}
                style={{
                  padding: '6px 14px', background: '#AB8CFF', color: '#fff',
                  border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 13,
                }}
              >
                Take control
              </button>
            )}
            <button
              onClick={toggleFullscreen}
              title="Present fullscreen"
              style={{
                padding: '6px 14px', background: '#2a2a2a', color: '#fff',
                border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 13,
              }}
            >
              ▶ Present
            </button>
          </div>
        </div>
      )}

      {/* Main */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        {/* Thumbnails — hidden in fullscreen */}
        {!isFullscreen && (
          <Thumbnails
            slideCount={slideCount}
            activeSlide={currentSlide ?? 0}
            onSelect={handleSelect}
          />
        )}
        <div
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          style={{ flex: 1, position: 'relative' }}
        >
          <SlideFrame
            ref={frameRef}
            slug={slug}
            onSlideChange={handleSlideChange}
            onDeckInfo={setSlideCount}
          />
          <CursorOverlay />
          <DrawingCanvas activeSlide={currentSlide ?? 0} isPresenter={isPresenter} />
          {/* Exit fullscreen button */}
          {isFullscreen && (
            <button
              onClick={toggleFullscreen}
              style={{
                position: 'absolute', top: 16, right: 16, zIndex: 20,
                padding: '6px 14px', background: 'rgba(0,0,0,0.5)', color: '#fff',
                border: '1px solid rgba(255,255,255,0.15)', borderRadius: 6,
                cursor: 'pointer', fontSize: 13,
              }}
            >
              ✕ Exit
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
