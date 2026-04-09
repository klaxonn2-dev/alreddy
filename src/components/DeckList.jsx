import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';

export default function DeckList({ user }) {
  const [decks, setDecks] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    fetch('/decks/manifest.json')
      .then((r) => r.json())
      .then((data) => { setDecks(data.decks || []); setLoading(false); })
      .catch(() => { setDecks([]); setLoading(false); });
  }, []);

  const handleSignOut = () => supabase.auth.signOut();

  return (
    <div style={{ minHeight: '100vh', background: '#111', padding: 40 }}>
      {/* Header */}
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        marginBottom: 48,
      }}>
        <img src="/logo.png" alt="Hily" style={{ height: 32 }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ color: '#555', fontSize: 14 }}>{user.email}</span>
          <button
            onClick={handleSignOut}
            style={{
              padding: '6px 14px', background: 'transparent', color: '#555',
              border: '1px solid #2a2a2a', borderRadius: 6, cursor: 'pointer', fontSize: 13,
            }}
          >
            Sign out
          </button>
        </div>
      </div>

      {/* Grid */}
      {loading ? (
        <p style={{ color: '#444' }}>Loading…</p>
      ) : decks.length === 0 ? (
        <p style={{ color: '#444' }}>No decks in manifest.json</p>
      ) : (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
          gap: 16,
        }}>
          {decks.map((deck) => (
            <div
              key={deck.slug}
              onClick={() => navigate(`/viewer/${deck.slug}`)}
              style={{
                background: '#1a1a1a', borderRadius: 10, padding: 20,
                cursor: 'pointer', border: '1px solid #2a2a2a',
                transition: 'border-color 0.15s',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.borderColor = '#3a3a3a'; }}
              onMouseLeave={(e) => { e.currentTarget.style.borderColor = '#2a2a2a'; }}
            >
              <div style={{ fontSize: 11, color: '#555', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                {deck.date}
              </div>
              <div style={{ fontSize: 17, fontWeight: 600, color: '#fff', marginBottom: 4 }}>
                {deck.title}
              </div>
              {deck.tagline && (
                <div style={{ fontSize: 13, color: '#666' }}>{deck.tagline}</div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
