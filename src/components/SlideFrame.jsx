import { useRef, useEffect, forwardRef, useImperativeHandle } from 'react';

const SlideFrame = forwardRef(function SlideFrame({ slug, onSlideChange, onDeckInfo }, ref) {
  const iframeRef = useRef(null);

  useImperativeHandle(ref, () => ({
    goTo(index) {
      iframeRef.current?.contentWindow?.postMessage({ type: 'goTo', index }, '*');
    },
  }));

  useEffect(() => {
    const handler = (e) => {
      if (e.data?.type === 'slideChanged') {
        const idx = e.data.current ?? e.data.index ?? 0;
        onSlideChange?.(idx);
      }
      if (e.data?.type === 'deckInfo') {
        const count = e.data.count || e.data.total || e.data.slideCount || 0;
        if (count > 0) onDeckInfo?.(count);
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [onSlideChange, onDeckInfo]);

  return (
    <iframe
      ref={iframeRef}
      src={`/decks/${slug}.html`}
      style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
      title={`Deck: ${slug}`}
    />
  );
});

export default SlideFrame;
