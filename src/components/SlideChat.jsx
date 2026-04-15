// src/components/SlideChat.jsx
import { useState, useRef, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';

// Inject CSS animations once into <head>
const KEYFRAMES = `
@keyframes scIn      { from{opacity:0;transform:translateY(8px)} to{opacity:1;transform:translateY(0)} }
@keyframes scBadge   { from{opacity:0;transform:translateY(6px)} to{opacity:1;transform:translateY(0)} }
@keyframes scCursor  { 0%,100%{opacity:1} 50%{opacity:0} }
@keyframes scDot     { 0%,100%{opacity:.25;transform:scale(.8)} 50%{opacity:1;transform:scale(1)} }
@keyframes scOrb     { 0%,100%{box-shadow:0 0 28px rgba(240,104,64,.15)} 50%{box-shadow:0 0 28px rgba(240,104,64,.35)} }
@keyframes scShimmer { 0%{transform:translateX(-100%)} 100%{transform:translateX(200%)} }
`;
let _stylesInjected = false;
function ensureStyles() {
  if (_stylesInjected) return;
  _stylesInjected = true;
  const el = document.createElement('style');
  el.textContent = KEYFRAMES;
  document.head.appendChild(el);
}

/**
 * SlideChat — shared AI chat panel for DesignerPanel and SectionEditor.
 *
 * Props:
 *   sectionId          uuid      — template_sections.id, used as history key
 *   existingHtml       string    — current slide HTML (sent as context on first message)
 *   accentColor        string    — hex accent color passed to edge function
 *   projectId          uuid      — for skills lookup in edge function
 *   orgId              uuid      — for ai_usage logging
 *   userName           string    — first name for empty-state greeting
 *   onHtmlUpdate       fn(html, usage) — called after stream completes with new HTML
 *   onStreamingChange  fn(bool)  — true while HTML is being generated (caller shows skeleton)
 */
export default function SlideChat({
  sectionId, existingHtml, accentColor, projectId, orgId,
  userName, onHtmlUpdate, onStreamingChange,
}) {
  const { user } = useAuth();
  const [messages,      setMessages]      = useState([]);
  // phase: 'idle' | 'dots' | 'streaming' | 'html'
  // dots   = waiting for first token
  // streaming = text tokens arriving
  // html   = HTML portion is streaming (silent)
  const [phase,         setPhase]         = useState('idle');
  const [streamText,    setStreamText]    = useState('');
  const [input,         setInput]         = useState('');
  const [focused,       setFocused]       = useState(false);
  const [clearState,    setClearState]    = useState('none'); // 'none' | 'confirm'

  const streamRef   = useRef('');  // accumulates streaming text without triggering layout
  const endRef      = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => { ensureStyles(); }, []);

  // Load history on mount
  useEffect(() => {
    if (!sectionId) return;
    supabase
      .from('slide_chat_messages')
      .select('id, role, content')
      .eq('section_id', sectionId)
      .order('created_at', { ascending: true })
      .limit(20)
      .then(({ data }) => {
        if (data?.length) {
          setMessages(data.map((r, i) => ({ role: r.role, content: r.content, id: r.id ?? `h-${i}` })));
        }
      });
  }, [sectionId]);

  // Auto-scroll to bottom whenever messages or stream text changes
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamText, phase]);

  const resizeTextarea = useCallback((el) => {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 80) + 'px'; // max ~4 lines
  }, []);

  const handleInputChange = (e) => {
    setInput(e.target.value);
    resizeTextarea(e.target);
  };

  const handleSend = async () => {
    const msg = input.trim();
    if (!msg || phase !== 'idle') return;

    // Optimistic user message
    setMessages(prev => [...prev, { role: 'user', content: msg, id: `u-${Date.now()}` }]);
    setInput('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    setPhase('dots');
    setClearState('none');

    let reader = null;
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const jwt = session?.access_token ?? import.meta.env.VITE_SUPABASE_ANON_KEY;

      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/generate-slide-html`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${jwt}`,
            'Content-Type': 'application/json',
            apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
          },
          body: JSON.stringify({
            message: msg,
            existing_html: existingHtml || null,
            accent_color: accentColor || '#7c3aed',
            project_id: projectId,
            section_id: sectionId,
          }),
        }
      );

      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);

      reader = res.body.getReader();
      const decoder = new TextDecoder();
      streamRef.current = '';

      outer: while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const raw = decoder.decode(value, { stream: true });
        for (const line of raw.split('\n')) {
          if (!line.startsWith('data: ')) continue;
          let evt;
          try { evt = JSON.parse(line.slice(6)); } catch { continue; }

          if (evt.type === 'delta') {
            streamRef.current += evt.text;
            setStreamText(streamRef.current);
            setPhase(p => p === 'dots' ? 'streaming' : p);

          } else if (evt.type === 'html_start') {
            setPhase('html');
            onStreamingChange?.(true);

          } else if (evt.type === 'done') {
            const finalText = streamRef.current.trim() || '✓ Слайд оновлено';
            streamRef.current = '';
            setStreamText('');
            setMessages(prev => [
              ...prev,
              { role: 'assistant', content: finalText, ts: new Date(), id: `a-${Date.now()}` },
            ]);
            setPhase('idle');
            onStreamingChange?.(false);
            onHtmlUpdate?.(evt.html, evt.usage);

            // Log usage (fire and forget)
            if (evt.usage && orgId) {
              supabase.from('ai_usage').insert({
                org_id: orgId,
                user_id: user?.id ?? null,
                model: 'claude-sonnet-4-6',
                input_tokens:  evt.usage.input_tokens  ?? 0,
                output_tokens: evt.usage.output_tokens ?? 0,
              }).then(() => {});
            }

            setTimeout(() => textareaRef.current?.focus(), 60);
            break outer;

          } else if (evt.type === 'error') {
            throw new Error(evt.message || 'Generation failed');
          }
        }
      }
    } catch (err) {
      reader?.cancel().catch(() => {});
      console.error('[SlideChat]', err);
      streamRef.current = '';
      setStreamText('');
      setMessages(prev => [
        ...prev,
        { role: 'assistant', content: 'Не вдалося згенерувати слайд. Спробуй ще раз.', isError: true, id: `e-${Date.now()}` },
      ]);
      setPhase('idle');
      onStreamingChange?.(false);
    }
  };

  const handleClear = async () => {
    if (!sectionId) return;
    await supabase.from('slide_chat_messages').delete().eq('section_id', sectionId);
    setMessages([]);
    setClearState('none');
  };

  const busy = phase !== 'idle';
  const name = userName || user?.user_metadata?.full_name?.split(' ')[0] || '';
  const showEmpty = messages.length === 0 && !busy;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', fontFamily: t.font }}>

      {/* ── Messages ── */}
      <div style={{
        flex: 1, overflowY: 'auto', padding: '12px 10px',
        display: 'flex', flexDirection: 'column', gap: 10,
        scrollbarWidth: 'thin', scrollbarColor: `${t.surface3} transparent`,
      }}>

        {/* Empty state */}
        {showEmpty && (
          <div style={{
            flex: 1, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center',
            gap: 10, padding: '24px 16px', textAlign: 'center',
            animation: 'scIn 280ms cubic-bezier(0.23,1,0.32,1) both',
          }}>
            <div style={{
              width: 42, height: 42, borderRadius: '50%', flexShrink: 0,
              background: 'linear-gradient(135deg, #f06840, #d45830)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 18, fontWeight: 700, color: '#000',
              animation: 'scOrb 2s ease-in-out infinite',
            }}>✦</div>
            {name && (
              <div style={{ fontSize: 14, fontWeight: 600, color: t.textSub }}>
                Привіт, {name}
              </div>
            )}
            <div style={{ fontSize: 11, color: t.textMuted, lineHeight: 1.6, maxWidth: 200 }}>
              Опиши слайд або скажи що змінити — я зроблю все інше
            </div>
          </div>
        )}

        {/* Message list */}
        {messages.map((m) => (
          <MessageRow key={m.id} message={m} />
        ))}

        {/* Streaming bubble — dots phase */}
        {phase === 'dots' && (
          <div style={{ display: 'flex', gap: 7, alignItems: 'flex-start', animation: 'scIn 200ms cubic-bezier(0.23,1,0.32,1) both' }}>
            <AiAvatar />
            <div style={{ padding: '10px 13px', borderRadius: '3px 12px 12px 12px', background: t.surface2, display: 'flex', gap: 4, alignItems: 'center' }}>
              {[0, 0.2, 0.4].map(delay => (
                <div key={delay} style={{
                  width: 6, height: 6, borderRadius: '50%', background: t.accent,
                  animation: `scDot 1.2s ease-in-out ${delay}s infinite`,
                }} />
              ))}
            </div>
          </div>
        )}

        {/* Streaming bubble — text/html phase */}
        {(phase === 'streaming' || phase === 'html') && (
          <div style={{ display: 'flex', gap: 7, alignItems: 'flex-start' }}>
            <AiAvatar />
            <div style={{
              padding: '8px 11px', borderRadius: '3px 12px 12px 12px',
              background: t.surface2, color: t.text,
              fontSize: 12, lineHeight: 1.5, maxWidth: '85%',
            }}>
              {streamText}
              {phase === 'streaming' && (
                <span style={{
                  display: 'inline-block', width: 2, height: 13,
                  background: t.accent, marginLeft: 1, verticalAlign: 'middle',
                  animation: 'scCursor .8s step-end infinite',
                }} />
              )}
              {phase === 'html' && (
                <span style={{ marginLeft: 5, fontSize: 10, color: t.textMuted }}>
                  генерую слайд…
                </span>
              )}
            </div>
          </div>
        )}

        {/* History note + clear */}
        {messages.length > 0 && !busy && (
          <div style={{ textAlign: 'center', padding: '2px 0 4px' }}>
            {clearState === 'none' ? (
              <span style={{ fontSize: 10, color: t.textMuted }}>
                {messages.length} повідомлень ·{' '}
                <button
                  onClick={() => setClearState('confirm')}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 10, color: t.textMuted, textDecoration: 'underline', fontFamily: t.font, padding: 0 }}
                >
                  очистити
                </button>
              </span>
            ) : (
              <span style={{ fontSize: 10, color: t.textMuted, animation: 'scIn 150ms ease both' }}>
                Видалити всі {messages.length}?{' '}
                <button onClick={handleClear}     style={{ background:'none',border:'none',cursor:'pointer',fontSize:10,color:'#f87171',fontFamily:t.font,padding:'0 6px 0 0' }}>Так</button>
                <button onClick={() => setClearState('none')} style={{ background:'none',border:'none',cursor:'pointer',fontSize:10,color:t.textMuted,fontFamily:t.font,padding:0 }}>Ні</button>
              </span>
            )}
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* ── Input ── */}
      <div style={{ padding: '6px 10px 10px', flexShrink: 0 }}>
        <div style={{
          background: t.surface2,
          border: `1.5px solid ${focused ? 'rgba(240,104,64,.35)' : t.border}`,
          borderRadius: 12,
          boxShadow: focused ? '0 0 0 3px rgba(240,104,64,.08)' : 'none',
          padding: '9px 10px 8px',
          display: 'flex', flexDirection: 'column', gap: 6,
          transition: 'border-color 150ms ease, box-shadow 150ms ease',
        }}>
          <textarea
            ref={textareaRef}
            value={input}
            onChange={handleInputChange}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
            placeholder="Опиши слайд або зміну…"
            disabled={busy}
            rows={1}
            style={{
              background: 'none', border: 'none', outline: 'none',
              fontSize: 12, color: busy ? t.textMuted : t.text,
              fontFamily: t.font, resize: 'none', lineHeight: '20px',
              minHeight: 20, maxHeight: 80, overflow: 'hidden auto',
              opacity: busy ? 0.45 : 1, transition: 'opacity 150ms',
            }}
          />
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{
              fontSize: 10, color: t.textMuted,
              opacity: focused && !busy ? 1 : 0,
              transition: 'opacity 150ms ease',
              userSelect: 'none',
            }}>
              ↵ відправити · shift+↵ рядок
            </span>
            <SendButton busy={busy} hasInput={!!input.trim()} onClick={handleSend} />
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────

function AiAvatar() {
  return (
    <div style={{
      width: 22, height: 22, borderRadius: '50%', flexShrink: 0,
      background: 'linear-gradient(135deg, #f06840, #d45830)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontSize: 9, fontWeight: 700, color: '#000', marginTop: 2,
    }}>✦</div>
  );
}

function MessageRow({ message: m }) {
  const isUser = m.role === 'user';
  const ts = m.ts instanceof Date
    ? m.ts.toLocaleTimeString('uk', { hour: '2-digit', minute: '2-digit' })
    : null;

  return (
    <div style={{
      display: 'flex',
      flexDirection: isUser ? 'row-reverse' : 'row',
      gap: 7, alignItems: 'flex-start',
      animation: 'scIn 200ms cubic-bezier(0.23,1,0.32,1) both',
    }}>
      {!isUser && <AiAvatar />}
      <div style={{
        padding: '8px 11px',
        borderRadius: isUser ? '12px 12px 3px 12px' : '3px 12px 12px 12px',
        background: isUser
          ? 'rgba(240,104,64,0.13)'
          : m.isError ? 'rgba(239,68,68,0.10)' : t.surface2,
        color: isUser ? t.accent : m.isError ? '#f87171' : t.text,
        fontSize: 12, lineHeight: 1.5, maxWidth: '85%',
      }}>
        {m.content}
        {!isUser && !m.isError && ts && (
          <span style={{ display: 'block', fontSize: 10, color: t.textMuted, marginTop: 4, textAlign: 'right' }}>
            {ts}
          </span>
        )}
      </div>
    </div>
  );
}

function SendButton({ busy, hasInput, onClick }) {
  const [pressed, setPressed] = useState(false);
  const disabled = busy || !hasInput;
  return (
    <button
      onClick={onClick}
      onPointerDown={() => !disabled && setPressed(true)}
      onPointerUp={() => setPressed(false)}
      onPointerLeave={() => setPressed(false)}
      disabled={disabled}
      style={{
        width: 28, height: 28, borderRadius: 8, border: 'none',
        cursor: disabled ? 'default' : 'pointer',
        background: disabled ? t.surface3 : t.accent,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        transform: pressed ? 'scale(0.95)' : 'scale(1)',
        transition: 'transform 100ms ease-out, background 150ms ease',
        flexShrink: 0,
      }}
    >
      {/* Arrow-up icon */}
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
        <path d="M6 10V2M2 6L6 2L10 6"
          stroke={disabled ? t.textMuted : '#000'}
          strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
