import { useState, useRef, useCallback, useEffect } from 'react';
import { useStorage, useMutation, useSelf, useUpdateMyPresence } from '../liveblocks.config';
import SlideFrame from './SlideFrame';
import Thumbnails from './Thumbnails';
import PresenceBar from './PresenceBar';
import CursorOverlay from './CursorOverlay';
import DrawingCanvas from './DrawingCanvas';

export default function Viewer({ slug, user }) {
  const [slideCount, setSlideCount] = useState(1);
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
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      {/* Top bar */}
      <div style={{
        height: 48, background: '#1a1a1a', borderBottom: '1px solid #2a2a2a',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 16px', flexShrink: 0,
      }}>
        <span style={{ color: '#555', fontSize: 13 }}>{slug}</span>
        <PresenceBar />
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
      </div>
      {/* Main */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        <Thumbnails
          slideCount={slideCount}
          activeSlide={currentSlide ?? 0}
          onSelect={handleSelect}
        />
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
        </div>
      </div>
    </div>
  );
}
