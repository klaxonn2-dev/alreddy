import { useState, useRef, useCallback } from 'react';
import SlideFrame from './SlideFrame';
import Thumbnails from './Thumbnails';

export default function Viewer({ slug, user }) {
  const [slideCount, setSlideCount] = useState(1);
  const [activeSlide, setActiveSlide] = useState(0);
  const frameRef = useRef(null);

  const handleSlideChange = useCallback((idx) => {
    setActiveSlide(idx);
  }, []);

  const handleSelect = useCallback((idx) => {
    setActiveSlide(idx);
    frameRef.current?.goTo(idx);
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      {/* Top bar */}
      <div style={{
        height: 48, background: '#1a1a1a', borderBottom: '1px solid #2a2a2a',
        display: 'flex', alignItems: 'center', padding: '0 16px',
        flexShrink: 0,
      }}>
        <span style={{ color: '#555', fontSize: 13 }}>{slug}</span>
      </div>
      {/* Main */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        <Thumbnails
          slideCount={slideCount}
          activeSlide={activeSlide}
          onSelect={handleSelect}
        />
        <div style={{ flex: 1, position: 'relative' }}>
          <SlideFrame
            ref={frameRef}
            slug={slug}
            onSlideChange={handleSlideChange}
            onDeckInfo={setSlideCount}
          />
        </div>
      </div>
    </div>
  );
}
