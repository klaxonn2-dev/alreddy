import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';

const PLANS = [
  {
    id: 'free',
    name: 'Free',
    subtitle: 'For individuals getting started',
    price_monthly: 0,
    price_yearly: 0,
    features: [
      { label: '1 project' },
      { label: '3 decks' },
      { label: '1 AI template' },
      { label: '5 team members' },
      { label: 'Alreddy branding', dim: true },
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    subtitle: 'For teams that move fast',
    price_monthly: 29,
    price_yearly: 23,
    recommended: true,
    features: [
      { label: 'Unlimited projects' },
      { label: 'Unlimited decks' },
      { label: 'Unlimited templates' },
      { label: '25 team members' },
      { label: 'No branding' },
      { label: 'Analytics' },
    ],
  },
  {
    id: 'business',
    name: 'Business',
    subtitle: 'For growing organizations',
    price_monthly: 79,
    price_yearly: 63,
    features: [
      { label: 'Everything in Pro' },
      { label: 'Unlimited members' },
      { label: 'Custom domain' },
      { label: 'SSO / SAML' },
      { label: 'Priority support' },
      { label: 'SLA guarantee' },
    ],
  },
];

const PLAN_ORDER = ['free', 'pro', 'business'];

export default function BillingPage() {
  const { orgSlug } = useParams();
  const { user } = useAuth();
  const [org, setOrg] = useState(null);
  const [projectCount, setProjectCount] = useState(0);
  const [memberCount, setMemberCount] = useState(0);
  const [templateCount, setTemplateCount] = useState(0);
  const [deckCount, setDeckCount] = useState(0);
  const [upgradeTarget, setUpgradeTarget] = useState(null);
  const [billing, setBilling] = useState('yearly');
  const [aiTokensUsed, setAiTokensUsed] = useState(0);

  useEffect(() => {
    if (!orgSlug || !user) return;
    supabase
      .from('organizations')
      .select('id, name, plan, plan_limits')
      .eq('slug', orgSlug)
      .single()
      .then(async ({ data }) => {
        if (!data) return;
        setOrg(data);
        const [{ count: pc }, { count: mc }, projectsData] = await Promise.all([
          supabase.from('projects').select('id', { count: 'exact', head: true }).eq('org_id', data.id),
          supabase.from('org_members').select('user_id', { count: 'exact', head: true }).eq('org_id', data.id),
          supabase.from('projects').select('id').eq('org_id', data.id),
        ]);
        setProjectCount(pc ?? 0);
        setMemberCount(mc ?? 0);
        if (projectsData.data?.length) {
          const projectIds = projectsData.data.map(p => p.id);
          const [{ count: tc }, { count: dc }] = await Promise.all([
            supabase.from('templates').select('id', { count: 'exact', head: true }).in('project_id', projectIds),
            supabase.from('decks').select('id', { count: 'exact', head: true }).in('project_id', projectIds),
          ]);
          setTemplateCount(tc ?? 0);
          setDeckCount(dc ?? 0);
        }

        // Current-month AI token usage
        const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
        const { data: usageRows } = await supabase
          .from('ai_usage')
          .select('input_tokens, output_tokens')
          .eq('org_id', data.id)
          .gte('created_at', monthStart);
        if (usageRows) {
          const total = usageRows.reduce((sum, r) => sum + (r.input_tokens || 0) + (r.output_tokens || 0), 0);
          setAiTokensUsed(total);
        }
      });
  }, [orgSlug, user]);

  const plan   = org?.plan_limits?.plan ?? 'free';
  const limits = org?.plan_limits || { max_projects: 1, max_members: 5, max_templates: 1, max_decks: 3 };
  const currentPlanIdx = PLAN_ORDER.indexOf(plan);

  const AI_TOKEN_DEFAULTS = { free: 50000, pro: 500000, business: 2000000 };
  const maxAiTokens = limits.max_ai_tokens || AI_TOKEN_DEFAULTS[plan] || 50000;
  // Display in thousands so the circles stay readable
  const aiUsedK = Math.round(aiTokensUsed / 1000);
  const maxAiTokensK = Math.round(maxAiTokens / 1000);

  return (
    <div style={{ padding: '40px 40px 80px', fontFamily: t.font, maxWidth: 680, margin: '0 auto' }}>
      {/* Header */}
      <div style={{ marginBottom: 32 }}>
        <p style={{ fontSize: 11, fontWeight: 600, color: t.textMuted, textTransform: 'uppercase', letterSpacing: '0.1em', margin: 0 }}>
          Billing
        </p>
        <h1 style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em', color: t.text, margin: '6px 0 0' }}>
          Plan & usage
        </h1>
      </div>

      {/* Current plan card */}
      <div style={{
        background: t.surface1, border: `1px solid ${t.border}`,
        borderRadius: t.r['2xl'], padding: '24px 28px', marginBottom: 24,
      }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 8 }}>
          <div>
            <p style={{ fontSize: 12, color: t.textMuted, margin: '0 0 4px', textTransform: 'uppercase', letterSpacing: '0.07em', fontWeight: 600 }}>
              Current plan
            </p>
            <p style={{ fontSize: 22, fontWeight: 700, color: t.text, margin: '0 0 2px', letterSpacing: '-0.02em', textTransform: 'capitalize' }}>
              {plan}
            </p>
            <p style={{ fontSize: 12, color: t.textMuted, margin: 0 }}>
              {plan === 'free' ? 'Free forever · No credit card required' : 'Renews May 14, 2027'}
            </p>
          </div>
          {plan !== 'free' && (
            <PlanBadge plan={plan} />
          )}
        </div>

        <div style={{ height: 1, background: t.border, margin: '20px 0' }} />

        <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}>
          <LimitCircle label="Projects"  used={projectCount}  max={limits.max_projects} />
          <LimitCircle label="Templates" used={templateCount} max={limits.max_templates} />
          <LimitCircle label="Decks"     used={deckCount}     max={limits.max_decks} />
          <LimitCircle label="Members"   used={memberCount}   max={limits.max_members} />
          <LimitCircle label="AI (K tok)" used={aiUsedK}      max={maxAiTokensK} />
        </div>
      </div>

      {/* Billing toggle */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <p style={{ fontSize: 13, fontWeight: 600, color: t.text, margin: 0 }}>Choose a plan</p>
        <div style={{
          display: 'flex', alignItems: 'center',
          background: t.surface2, border: `1px solid ${t.border}`,
          borderRadius: t.r.lg, padding: 3, gap: 2,
        }}>
          {['monthly', 'yearly'].map(b => (
            <button
              key={b}
              onClick={() => setBilling(b)}
              style={{
                padding: '4px 12px',
                background: billing === b ? t.surface3 : 'transparent',
                border: 'none', borderRadius: t.r.md,
                fontSize: 12, fontWeight: billing === b ? 600 : 400,
                color: billing === b ? t.text : t.textMuted,
                cursor: 'pointer', fontFamily: t.font, transition: t.trans,
                display: 'flex', alignItems: 'center', gap: 5,
              }}
            >
              {b === 'yearly' ? 'Yearly' : 'Monthly'}
              {b === 'yearly' && (
                <span style={{
                  fontSize: 10, fontWeight: 700, color: '#4ade80',
                  background: '#4ade8018', borderRadius: 4, padding: '1px 5px',
                }}>−20%</span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Plan cards */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginBottom: 24 }}>
        {PLANS.map(p => {
          const isCurrent = p.id === plan;
          const isUpgrade = PLAN_ORDER.indexOf(p.id) > currentPlanIdx;
          const price = billing === 'yearly' ? p.price_yearly : p.price_monthly;
          return (
            <PlanCard
              key={p.id}
              plan={p}
              price={price}
              billing={billing}
              isCurrent={isCurrent}
              isUpgrade={isUpgrade}
              onSelect={() => isUpgrade && setUpgradeTarget(p.id)}
            />
          );
        })}
      </div>

      {upgradeTarget && (
        <UpgradeModal
          plan={PLANS.find(p => p.id === upgradeTarget)}
          billing={billing}
          setBilling={setBilling}
          onClose={() => setUpgradeTarget(null)}
        />
      )}
    </div>
  );
}

function PlanCard({ plan, price, billing, isCurrent, isUpgrade, onSelect }) {
  const [hov, setHov] = useState(false);
  const isRecommended = plan.recommended;

  return (
    <div
      style={{
        background: t.surface1,
        border: `1px solid ${isCurrent ? 'var(--accent-alpha-40)' : isRecommended ? 'var(--accent-alpha-20)' : t.border}`,
        borderRadius: t.r['2xl'], padding: '20px 18px',
        display: 'flex', flexDirection: 'column', gap: 0,
        position: 'relative',
        boxShadow: isRecommended ? '0 0 0 1px var(--accent-alpha-20)' : 'none',
      }}
    >
      {isRecommended && !isCurrent && (
        <div style={{
          position: 'absolute', top: -1, left: '50%', transform: 'translateX(-50%)',
          background: t.accent, color: t.btnPrimaryText,
          fontSize: 10, fontWeight: 700, padding: '2px 10px',
          borderRadius: '0 0 8px 8px', letterSpacing: '0.06em', textTransform: 'uppercase',
          whiteSpace: 'nowrap',
        }}>
          Recommended
        </div>
      )}

      <p style={{ fontSize: 13, fontWeight: 700, color: t.text, margin: '0 0 2px' }}>{plan.name}</p>
      <p style={{ fontSize: 11, color: t.textMuted, margin: '0 0 16px', lineHeight: 1.4 }}>{plan.subtitle}</p>

      <div style={{ marginBottom: 16 }}>
        {price === 0 ? (
          <p style={{ fontSize: 20, fontWeight: 700, color: t.text, margin: 0 }}>Free</p>
        ) : (
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 3 }}>
            <span style={{ fontSize: 20, fontWeight: 700, color: t.text }}>${price}</span>
            <span style={{ fontSize: 11, color: t.textMuted }}>/mo</span>
          </div>
        )}
        {billing === 'yearly' && price > 0 && (
          <p style={{ fontSize: 11, color: t.textMuted, margin: '2px 0 0' }}>
            billed ${price * 12}/yr
          </p>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginBottom: 20, flex: 1 }}>
        {plan.features.map((f, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" style={{ flexShrink: 0 }}>
              {f.dim
                ? <path d="M2 6h8" stroke={t.border} strokeWidth="1.5" strokeLinecap="round"/>
                : <path d="M2 6L4.5 8.5L10 3" stroke="var(--accent)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              }
            </svg>
            <span style={{ fontSize: 12, color: f.dim ? t.textMuted : t.textSub, lineHeight: 1.3 }}>{f.label}</span>
          </div>
        ))}
      </div>

      <button
        onClick={onSelect}
        onMouseEnter={() => setHov(true)}
        onMouseLeave={() => setHov(false)}
        disabled={isCurrent || !isUpgrade}
        style={{
          padding: '8px 12px', width: '100%',
          background: isCurrent
            ? t.surface2
            : isUpgrade
              ? (hov ? t.accentHover : t.accent)
              : t.surface2,
          color: isCurrent ? t.textMuted : isUpgrade ? '#000' : t.textMuted,
          border: 'none', borderRadius: t.r.md,
          fontSize: 12, fontWeight: 600, fontFamily: t.font,
          cursor: isCurrent || !isUpgrade ? 'default' : 'pointer',
          transition: t.trans,
        }}
      >
        {isCurrent ? 'Current plan' : isUpgrade ? `Upgrade to ${plan.name}` : 'Downgrade'}
      </button>
    </div>
  );
}

function UpgradeModal({ plan, billing, setBilling, onClose }) {
  const [showComingSoon, setShowComingSoon] = useState(false);
  const price = billing === 'yearly' ? plan.price_yearly : plan.price_monthly;

  useEffect(() => {
    function onKey(e) { if (e.key === 'Escape') onClose(); }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 400,
        background: 'rgba(0,0,0,0.6)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontFamily: t.font,
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: t.surface1, border: `1px solid ${t.border}`,
          borderRadius: t.r['2xl'], padding: '28px 32px',
          width: 400, boxShadow: '0 24px 64px rgba(0,0,0,0.5)',
        }}
      >
        <p style={{ fontSize: 11, fontWeight: 600, color: t.textMuted, textTransform: 'uppercase', letterSpacing: '0.08em', margin: '0 0 6px' }}>
          Upgrade to
        </p>
        <p style={{ fontSize: 22, fontWeight: 700, color: t.text, margin: '0 0 20px', letterSpacing: '-0.02em' }}>
          {plan.name}
        </p>

        {/* Billing toggle */}
        <div style={{
          display: 'flex', background: t.surface2,
          border: `1px solid ${t.border}`, borderRadius: t.r.lg,
          padding: 3, gap: 2, marginBottom: 20,
        }}>
          {['monthly', 'yearly'].map(b => (
            <button
              key={b}
              onClick={() => setBilling(b)}
              style={{
                flex: 1, padding: '6px 0',
                background: billing === b ? t.surface3 : 'transparent',
                border: 'none', borderRadius: t.r.md,
                fontSize: 12, fontWeight: billing === b ? 600 : 400,
                color: billing === b ? t.text : t.textMuted,
                cursor: 'pointer', fontFamily: t.font, transition: t.trans,
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
              }}
            >
              {b === 'yearly' ? 'Yearly' : 'Monthly'}
              {b === 'yearly' && (
                <span style={{ fontSize: 10, fontWeight: 700, color: '#4ade80', background: '#4ade8018', borderRadius: 4, padding: '1px 5px' }}>
                  −20%
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Price */}
        <div style={{
          background: t.surface2, border: `1px solid ${t.border}`,
          borderRadius: t.r.xl, padding: '16px 20px', marginBottom: 20,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <div>
            <p style={{ fontSize: 12, color: t.textMuted, margin: '0 0 2px' }}>
              {plan.name} · {billing === 'yearly' ? 'Annual' : 'Monthly'}
            </p>
            {billing === 'yearly' && (
              <p style={{ fontSize: 11, color: '#4ade80', margin: 0 }}>
                Save ${(plan.price_monthly - plan.price_yearly) * 12}/yr
              </p>
            )}
          </div>
          <div style={{ textAlign: 'right' }}>
            <span style={{ fontSize: 24, fontWeight: 700, color: t.text }}>${price}</span>
            <span style={{ fontSize: 12, color: t.textMuted }}>/mo</span>
          </div>
        </div>

        {showComingSoon ? (
          <div style={{
            background: t.accentAlpha10, border: `1px solid ${t.accentAlpha20}`,
            borderRadius: t.r.lg, padding: '14px 16px', textAlign: 'center',
          }}>
            <p style={{ fontSize: 13, fontWeight: 600, color: t.text, margin: '0 0 4px' }}>Coming soon</p>
            <p style={{ fontSize: 12, color: t.textMuted, margin: 0 }}>
              Payment processing will be available in the next release.
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={onClose}
              style={{
                flex: 1, padding: '9px 0',
                background: 'transparent', color: t.textSub,
                border: `1px solid ${t.border}`, borderRadius: t.r.md,
                fontSize: 13, fontWeight: 500, fontFamily: t.font, cursor: 'pointer',
                transition: t.trans,
              }}
            >
              Cancel
            </button>
            <button
              onClick={() => setShowComingSoon(true)}
              style={{
                flex: 2, padding: '9px 0',
                background: t.accent, color: t.btnPrimaryText,
                border: 'none', borderRadius: t.r.md,
                fontSize: 13, fontWeight: 600, fontFamily: t.font, cursor: 'pointer',
                transition: t.trans,
              }}
            >
              Continue to payment →
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

function PlanBadge({ plan }) {
  return (
    <div style={{
      padding: '4px 12px',
      background: t.accentAlpha20, border: `1px solid ${t.accentAlpha40}`,
      borderRadius: 20, fontSize: 11, fontWeight: 700,
      color: t.accent, textTransform: 'uppercase', letterSpacing: '0.07em',
    }}>
      {plan}
    </div>
  );
}

function LimitCircle({ label, used, max }) {
  const pct  = max <= 0 || max === -1 ? 0 : Math.min(100, (used / max) * 100);
  const color = pct >= 100 ? '#f56565' : pct >= 80 ? '#f6ad55' : t.accent;
  const r = 26, cx = 36, cy = 36;
  const circumference = 2 * Math.PI * r;
  const offset = circumference * (1 - pct / 100);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, flex: 1 }}>
      <svg width="72" height="72" viewBox="0 0 72 72">
        <circle cx={cx} cy={cy} r={r} fill="none" stroke={t.surface3} strokeWidth="4" />
        <circle
          cx={cx} cy={cy} r={r} fill="none"
          stroke={color} strokeWidth="4" strokeLinecap="round"
          strokeDasharray={circumference} strokeDashoffset={offset}
          style={{ transform: 'rotate(-90deg)', transformOrigin: '36px 36px', transition: 'stroke-dashoffset 600ms cubic-bezier(0.23,1,0.32,1), stroke 300ms ease' }}
        />
        <text x={cx} y={cy - 5} textAnchor="middle" fill={t.text} fontSize="14" fontWeight="700" fontFamily={t.font}>{used}</text>
        <text x={cx} y={cy + 10} textAnchor="middle" fill={t.textMuted} fontSize="10" fontFamily={t.font}>/ {max === -1 ? '∞' : max}</text>
      </svg>
      <span style={{ fontSize: 11, color: t.textMuted, fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
        {label}
      </span>
    </div>
  );
}
