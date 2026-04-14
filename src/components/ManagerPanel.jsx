// src/components/ManagerPanel.jsx
import { useState, useRef, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';

/**
 * Right panel for PresentationFillPage.
 * Props:
 *   section        — template_sections row (with fields_definition, name)
 *   currentInputs  — { [key]: value } — current fill values for this section
 *   onInputsChange — (inputs: object) => void — called when AI returns new fill values
 *   orgId          — uuid of the current org (for usage tracking)
 *
 * Key this component on section.id so messages reset when section changes.
 */
export default function ManagerPanel({ section, currentInputs, onInputsChange, orgId }) {
  const [messages, setMessages]   = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [busy, setBusy]           = useState(false);
  const chatEndRef = useRef(null);
  const { user } = useAuth();

  // Greeting on mount (component is keyed by section.id, so this runs each time section changes)
  useEffect(() => {
    const fields = section.fields_definition || [];
    if (fields.length === 0) {
      setMessages([{ role: 'assistant', content: 'Ця секція ще не має полів для заповнення.' }]);
      return;
    }
    const fieldNames = fields.map(f => f.label || f.key).join(', ');
    setMessages([{
      role: 'assistant',
      content: `${section.name}: потрібно заповнити — ${fieldNames}. Напиши або встав текст, я розкладу по полях.`,
    }]);
  }, []);

  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  const handleSend = async () => {
    const msg = chatInput.trim();
    if (!msg || busy) return;
    setBusy(true);
    setChatInput('');
    setMessages(prev => [...prev, { role: 'user', content: msg }]);

    try {
      const { data, error } = await supabase.functions.invoke('fill-from-chat', {
        body: {
          message: msg,
          fields_definition: section.fields_definition || [],
          section_title: section.name,
        },
      });

      if (error || !data) {
        setMessages(prev => [...prev, { role: 'assistant', content: 'Не вдалося заповнити. Спробуй ще раз.' }]);
        return;
      }

      if (data.clarification) {
        setMessages(prev => [...prev, { role: 'assistant', content: data.clarification }]);
        return;
      }

      // Log token usage (fire-and-forget)
      if (data.usage && orgId) {
        supabase.from('ai_usage').insert({
          org_id: orgId,
          user_id: user?.id ?? null,
          model: 'claude-haiku-4-5-20251001',
          input_tokens: data.usage.input_tokens || 0,
          output_tokens: data.usage.output_tokens || 0,
        }).then(() => {});
      }

      const filledCount = Object.keys(data.inputs || {}).length;
      if (filledCount > 0) {
        onInputsChange({ ...currentInputs, ...data.inputs });
        setMessages(prev => [...prev, {
          role: 'assistant',
          content: `✓ Заповнено ${filledCount} ${filledCount === 1 ? 'поле' : 'поля'}. Слайд оновлено.`,
        }]);
      } else {
        setMessages(prev => [...prev, {
          role: 'assistant',
          content: 'Не вдалося розпізнати поля. Спробуй описати детальніше.',
        }]);
      }
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', content: 'Помилка мережі. Спробуй ще раз.' }]);
    } finally {
      setBusy(false);
    }
  };

  const fieldsCount = (section.fields_definition || []).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>

      {/* Section header */}
      <div style={{ padding: '10px 14px 9px', borderBottom: `1px solid ${t.border}`, flexShrink: 0 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: t.text }}>{section.name}</div>
        <div style={{ fontSize: 10, color: t.textMuted, marginTop: 2 }}>
          {fieldsCount} {fieldsCount === 1 ? 'поле' : 'поля'}
        </div>
      </div>

      {/* Chat messages */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {messages.map((m, i) => (
          <div key={i} style={{
            padding: '7px 10px', borderRadius: t.r.lg,
            background: m.role === 'user' ? t.accentDim : t.surface2,
            fontSize: 12, color: m.role === 'user' ? t.accent : t.textSub,
            alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
            maxWidth: '92%', lineHeight: 1.5,
          }}>
            {m.content}
          </div>
        ))}
        <div ref={chatEndRef} />
      </div>

      {/* Input */}
      <div style={{ padding: '8px 12px 12px', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <textarea
          value={chatInput}
          onChange={e => setChatInput(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
          placeholder="Напиши або встав текст…"
          rows={3}
          style={{
            resize: 'none', background: t.surface2, border: `1px solid ${t.border}`,
            borderRadius: t.r.md, padding: '8px 10px',
            fontSize: 12, color: t.text, fontFamily: t.font, outline: 'none',
          }}
        />
        <button onClick={handleSend} disabled={!chatInput.trim() || busy} style={{
          padding: '8px',
          background: busy || !chatInput.trim() ? t.surface3 : t.accent,
          color: busy || !chatInput.trim() ? t.textMuted : t.btnPrimaryText,
          border: 'none', borderRadius: t.r.md,
          fontSize: 12, fontWeight: 600, fontFamily: t.font,
          cursor: busy || !chatInput.trim() ? 'default' : 'pointer',
        }}>
          {busy ? 'Заповнення…' : '→ Заповнити'}
        </button>
      </div>

    </div>
  );
}
