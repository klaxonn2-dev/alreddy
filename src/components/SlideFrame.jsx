import { useRef, useEffect, forwardRef, useImperativeHandle } from 'react';

const SlideFrame = forwardRef(function SlideFrame({ slug, onSlideChange, onDeckInfo, initialOrder }, ref) {
  const iframeRef = useRef(null);

  useImperativeHandle(ref, () => ({
    goTo(index) {
      iframeRef.current?.contentWindow?.postMessage({ type: 'goTo', index }, '*');
    },
    reorder(order) {
      iframeRef.current?.contentWindow?.postMessage({ type: 'reorder', order }, '*');
    },
    setEmbedMode(isEmbed) {
      // Toggle the deck's own toolbars by flipping the body.embed class
      const body = iframeRef.current?.contentDocument?.body;
      if (body) body.classList.toggle('embed', isEmbed);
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
        if (count > 0) {
          onDeckInfo?.(count);
          if (initialOrder) {
            iframeRef.current?.contentWindow?.postMessage({ type: 'reorder', order: initialOrder }, '*');
          }
        }
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [onSlideChange, onDeckInfo]);

  const handleLoad = () => {
    // Request deck info after iframe loads (deck only sends deckInfo in response to getInfo)
    iframeRef.current?.contentWindow?.postMessage({ type: 'getInfo' }, '*');
  };

  return (
    <iframe
      ref={iframeRef}
      src={`/decks/${slug}.html?embed`}
      onLoad={handleLoad}
      style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
      title={`Deck: ${slug}`}
    />
  );
});

export default SlideFrame;
