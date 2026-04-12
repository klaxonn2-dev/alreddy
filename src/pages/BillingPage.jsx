import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';

export default function BillingPage() {
  const { orgSlug } = useParams();
  const { user } = useAuth();
  const [org, setOrg] = useState(null);

  useEffect(() => {
    if (!orgSlug || !user) return;
    supabase
      .from('organizations')
      .select('id, name, plan_limits')
      .eq('slug', orgSlug)
      .single()
      .then(({ data }) => setOrg(data ?? null));
  }, [orgSlug, user]);

  const plan   = org?.plan_limits?.plan ?? 'free';
  const maxProj = org?.plan_limits?.max_projects ?? 1;

  return (
    <div style={{ padding: '40px 40px 80px', fontFamily: t.font, maxWidth: 600, margin: '0 auto' }}>
      {/* Header */}
      <div style={{ marginBottom: 36 }}>
        <p style={{
          fontSize: 11, fontWeight: 600, color: t.textMuted,
          textTransform: 'uppercase', letterSpacing: '0.1em', margin: 0,
        }}>
          Billing
        </p>
        <h1 style={{
          fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em',
          color: t.text, margin: '6px 0 0',
        }}>
          Plan & usage
        </h1>
      </div>

      {/* Current plan card */}
      <div style={{
        background: t.surface1, border: `1px solid ${t.border}`,
        borderRadius: t.r['2xl'], padding: '24px 28px',
        marginBottom: 16,
      }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <div>
            <p style={{ fontSize: 12, color: t.textMuted, margin: '0 0 6px', textTransform: 'uppercase', letterSpacing: '0.07em', fontWeight: 600 }}>
              Current plan
            </p>
            <p style={{ fontSize: 22, fontWeight: 700, color: t.text, margin: 0, letterSpacing: '-0.02em', textTransform: 'capitalize' }}>
              {plan}
            </p>
          </div>
          <PlanBadge plan={plan} />
        </div>

        <div style={{ marginTop: 24, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <LimitRow label="Projects" value={maxProj} suffix="max" />
          <LimitRow label="Deck generation" value={plan === 'free' ? 'Not included' : 'Included'} />
          <LimitRow label="Team members" value={plan === 'free' ? '1' : 'Unlimited'} />
        </div>
      </div>

      {/* Upgrade banner */}
      {plan === 'free' && (
        <div style={{
          background: `${t.accent}0d`,
          border: `1px solid ${t.accent}30`,
          borderRadius: t.r['2xl'], padding: '20px 24px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16,
        }}>
          <div>
            <p style={{ fontSize: 14, fontWeight: 600, color: t.text, margin: '0 0 4px' }}>
              Upgrade to Pro
            </p>
            <p style={{ fontSize: 13, color: t.textSub, margin: 0, lineHeight: 1.5 }}>
              Unlimited projects, AI deck generation, and team collaboration.
            </p>
          </div>
          <UpgradeBtn />
        </div>
      )}

      {plan !== 'free' && (
        <p style={{ fontSize: 12, color: t.textMuted, marginTop: 8 }}>
          To manage your subscription, contact support.
        </p>
      )}
    </div>
  );
}

function PlanBadge({ plan }) {
  const isPro = plan === 'pro';
  return (
    <div style={{
      padding: '4px 12px',
      background: isPro ? `${t.accent}18` : t.surface2,
      border: `1px solid ${isPro ? `${t.accent}40` : t.border}`,
      borderRadius: 20,
      fontSize: 11, fontWeight: 700,
      color: isPro ? t.accent : t.textMuted,
      textTransform: 'uppercase', letterSpacing: '0.07em',
    }}>
      {plan}
    </div>
  );
}

function LimitRow({ label, value, suffix }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      padding: '10px 0',
      borderBottom: `1px solid ${t.border}`,
    }}>
      <span style={{ fontSize: 13, color: t.textSub }}>{label}</span>
      <span style={{ fontSize: 13, fontWeight: 500, color: t.text }}>
        {value}{suffix ? ` ${suffix}` : ''}
      </span>
    </div>
  );
}

function UpgradeBtn() {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <button
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      style={{
        padding: '8px 18px', flexShrink: 0,
        background: hov ? t.accentHover : t.accent,
        color: '#000', border: 'none', borderRadius: t.r.lg,
        fontSize: 13, fontWeight: 600, fontFamily: t.font,
        cursor: 'pointer',
        transform: pressed ? 'scale(0.97)' : 'scale(1)',
        transition: t.trans,
      }}
    >
      Upgrade
    </button>
  );
}
