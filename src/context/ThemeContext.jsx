// src/context/ThemeContext.jsx
import { createContext, useContext, useState, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';

const ThemeContext = createContext(null);

function resolveEffective(mode) {
  if (mode === 'light') return 'light';
  if (mode === 'dark') return '';   // '' = no attribute = dark default
  // auto: follow system
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : '';
}

function applyToDOM(mode) {
  const effective = resolveEffective(mode);
  if (effective === 'light') {
    document.documentElement.dataset.theme = 'light';
  } else {
    delete document.documentElement.dataset.theme;
  }
}

function applySchemeToDOM(scheme) {
  if (scheme && scheme !== 'color') {
    document.documentElement.dataset.scheme = scheme;
  } else {
    delete document.documentElement.dataset.scheme;
  }
}

// Apply immediately on module load — runs before React renders, prevents flash.
const _saved = localStorage.getItem('theme') ?? 'auto';
applyToDOM(_saved);

const _savedScheme = localStorage.getItem('scheme') ?? 'color';
applySchemeToDOM(_savedScheme);

export function ThemeProvider({ children }) {
  const { user } = useAuth();
  const [theme, setThemeState] = useState(_saved);
  const [scheme, setSchemeState] = useState(_savedScheme);
  const cleanupRef = useRef(null);

  // Sync from Supabase after login
  useEffect(() => {
    if (!user) return;
    supabase
      .from('presentation_users')
      .select('theme')
      .eq('id', user.id)
      .single()
      .then(({ data }) => {
        if (data?.theme && data.theme !== theme) {
          _applyTheme(data.theme);
        }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
    // _applyTheme is intentionally excluded — it only calls stable primitives (localStorage, applyToDOM, setThemeState).
    // Including it would cause infinite re-renders.
  }, [user?.id]);

  // System theme listener — only active in auto mode
  useEffect(() => {
    cleanupRef.current?.();
    cleanupRef.current = null;

    if (theme === 'auto') {
      const mq = window.matchMedia('(prefers-color-scheme: light)');
      const handler = () => applyToDOM('auto');
      mq.addEventListener('change', handler);
      cleanupRef.current = () => mq.removeEventListener('change', handler);
    }

    return () => { cleanupRef.current?.(); };
  }, [theme]);

  function _applyTheme(next) {
    localStorage.setItem('theme', next);
    applyToDOM(next);
    setThemeState(next);
  }

  function setTheme(next) {
    _applyTheme(next);
    if (user) {
      supabase
        .from('presentation_users')
        .update({ theme: next })
        .eq('id', user.id)
        .then(({ error }) => {
          if (error) console.warn('[ThemeContext] failed to persist theme:', error.message);
        });
    }
  }

  function setScheme(next) {
    localStorage.setItem('scheme', next);
    applySchemeToDOM(next);
    setSchemeState(next);
  }

  return (
    <ThemeContext.Provider value={{ theme, setTheme, scheme, setScheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
