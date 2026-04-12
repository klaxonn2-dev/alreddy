import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { t } from '../tokens';

export default function OrgMembers() {
  const { orgSlug } = useParams();
  const { user } = useAuth();
  const [org, setOrg] = useState(null);
  const [members, setMembers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [pendingInvites, setPendingInvites] = useState([]);
  const [myRole, setMyRole] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showInvite, setShowInvite] = useState(false);

  useEffect(() => {
    if (!orgSlug || !user) return;
    loadAll();
  }, [orgSlug, user]);

  async function loadAll() {
    setLoading(true);

    const { data: orgData } = await supabase
      .from('organizations')
      .select('id, name, slug, plan_limits')
      .eq('slug', orgSlug)
      .single();
    if (!orgData) { setLoading(false); return; }
    setOrg(orgData);

    const [{ data: memberData }, { data: projectData }, { data: inviteData }] = await Promise.all([
      supabase
        .from('org_members')
        .select('user_id, role, joined_at, presentation_users!inner(full_name, email, avatar_url)')
        .eq('org_id', orgData.id)
        .order('joined_at', { ascending: true }),
      supabase
        .from('projects')
        .select('id, name, slug')
        .eq('org_id', orgData.id)
        .order('created_at', { ascending: true }),
      supabase
        .from('invitations')
        .select('id, email, role, expires_at, created_at, project_id, projects(name)')
        .eq('org_id', orgData.id)
        .is('accepted_at', null)
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false }),
    ]);

    if (memberData) {
      setMembers(memberData);
      const me = memberData.find(m => m.user_id === user.id);
      setMyRole(me?.role ?? null);
    }
    if (projectData) setProjects(projectData);
    if (inviteData) setPendingInvites(inviteData);
    setLoading(false);
  }

  const canEdit   = myRole === 'owner' || myRole === 'admin';
  const maxMembers = org?.plan_limits?.max_members ?? -1;
  const atLimit    = maxMembers !== -1 && members.length >= maxMembers;

  const filtered = members.filter(m => {
    const q = search.toLowerCase();
    if (!q) return true;
    const pu = m.presentation_users;
    return pu.email?.toLowerCase().includes(q) || pu.full_name?.toLowerCase().includes(q);
  });

  async function handleRoleChange(userId, newRole) {
    if (!canEdit) return;
    const { error } = await supabase
      .from('org_members')
      .update({ role: newRole })
      .eq('org_id', org.id)
      .eq('user_id', userId);
    if (error) { console.error('Failed to update role:', error); return; }
    setMembers(prev => prev.map(m =>
      m.user_id === userId ? { ...m, role: newRole } : m
    ));
  }

  async function handleCancelInvite(inviteId) {
    if (!canEdit) return;
    const { error } = await supabase.from('invitations').delete().eq('id', inviteId);
    if (error) { console.error('Failed to cancel invite:', error); return; }
    setPendingInvites(prev => prev.filter(i => i.id !== inviteId));
  }

  async function handleRemove(userId) {
    if (!canEdit) return;
    if (!confirm('Remove this member from the organization?')) return;
    const { error } = await supabase
      .from('org_members')
      .delete()
      .eq('org_id', org.id)
      .eq('user_id', userId);
    if (error) { console.error('Failed to remove member:', error); return; }
    setMembers(prev => prev.filter(m => m.user_id !== userId));
  }

  if (loading) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        <div style={{
          width: 18, height: 18, borderRadius: '50%',
          border: `1.5px solid ${t.border}`, borderTopColor: t.accent,
          animation: 'spin 0.7s linear infinite',
        }} />
      </div>
    );
  }

  return (
    <div style={{ padding: '40px 40px 80px', fontFamily: t.font, maxWidth: 960, margin: '0 auto' }}>
      <style>{`
        @keyframes fadeUp { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes memberIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>
      {/* Header */}
      <div style={{ marginBottom: 28, display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, animation: 'fadeUp 250ms cubic-bezier(0.23,1,0.32,1) both' }}>
        <div>
          <p style={{ fontSize: 11, fontWeight: 600, color: t.textMuted, textTransform: 'uppercase', letterSpacing: '0.1em', margin: 0 }}>
            Members
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 6 }}>
            <h1 style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em', color: t.text, margin: 0 }}>
              Team
            </h1>
            <span style={{
              fontSize: 12, fontWeight: 600,
              color: atLimit ? '#f56565' : t.textMuted,
              background: atLimit ? '#f5656522' : t.surface2,
              border: `1px solid ${atLimit ? '#f5656544' : t.border}`,
              borderRadius: 20, padding: '2px 10px',
            }}>
              {members.length}{maxMembers !== -1 ? ` / ${maxMembers}` : ''} member{members.length !== 1 ? 's' : ''}
            </span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <SearchInput value={search} onChange={setSearch} />
          {canEdit && (
            <InviteBtn onClick={() => setShowInvite(true)} atLimit={atLimit} />
          )}
        </div>
      </div>

      {/* Table */}
      <div style={{
        background: t.surface1, border: `1px solid ${t.border}`,
        borderRadius: t.r['2xl'], overflow: 'hidden',
      }}>
        {/* Table header */}
        <div style={{
          display: 'grid', gridTemplateColumns: '2fr 2fr 1fr 1fr 40px',
          padding: '10px 20px',
          borderBottom: `1px solid ${t.border}`,
          fontSize: 11, fontWeight: 600, color: t.textMuted,
          textTransform: 'uppercase', letterSpacing: '0.08em',
        }}>
          <span>Name</span>
          <span>Email</span>
          <span>Role</span>
          <span>Joined</span>
          <span />
        </div>

        {filtered.length === 0 && (
          <div style={{ padding: '28px 20px', color: t.textMuted, fontSize: 13 }}>
            No members found.
          </div>
        )}

        {filtered.map((m, i) => {
          const pu = m.presentation_users;
          const isSelf = m.user_id === user.id;
          const isOwner = m.role === 'owner';
          return (
            <div
              key={m.user_id}
              style={{
                display: 'grid', gridTemplateColumns: '2fr 2fr 1fr 1fr 40px',
                padding: '12px 20px', alignItems: 'center',
                borderBottom: i < filtered.length - 1 ? `1px solid ${t.border}` : 'none',
                animation: `memberIn 280ms cubic-bezier(0.23,1,0.32,1) ${Math.min(i, 7) * 35}ms both`,
              }}
            >
              {/* Avatar + name */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Avatar name={pu.full_name} url={pu.avatar_url} />
                <span style={{ fontSize: 13, color: t.text, fontWeight: 500 }}>
                  {pu.full_name || '—'}{isSelf ? <span style={{ fontSize: 11, color: t.textMuted, marginLeft: 6 }}>(you)</span> : ''}
                </span>
              </div>

              {/* Email */}
              <span style={{ fontSize: 13, color: t.textSub }}>{pu.email}</span>

              {/* Role */}
              {canEdit && !isOwner && !isSelf ? (
                <RoleSelect value={m.role} onChange={r => handleRoleChange(m.user_id, r)} />
              ) : (
                <RoleBadge role={m.role} />
              )}

              {/* Joined */}
              <span style={{ fontSize: 12, color: t.textMuted }}>
                {new Date(m.joined_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
              </span>

              {/* Remove */}
              <div style={{ display: 'flex', justifyContent: 'center' }}>
                {canEdit && !isSelf && !isOwner && (
                  <RemoveBtn onClick={() => handleRemove(m.user_id)} />
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Pending invitations */}
      {canEdit && pendingInvites.length > 0 && (
        <div style={{ marginTop: 28 }}>
          <p style={{ fontSize: 11, fontWeight: 600, color: t.textMuted, textTransform: 'uppercase', letterSpacing: '0.08em', margin: '0 0 12px' }}>
            Pending invitations
          </p>
          <div style={{
            background: t.surface1, border: `1px solid ${t.border}`,
            borderRadius: t.r['2xl'], overflow: 'hidden',
          }}>
            {pendingInvites.map((inv, i) => (
              <div key={inv.id} style={{
                display: 'grid', gridTemplateColumns: '2fr 1fr 1fr auto',
                padding: '12px 20px', alignItems: 'center', gap: 12,
                borderBottom: i < pendingInvites.length - 1 ? `1px solid ${t.border}` : 'none',
                animation: `memberIn 280ms cubic-bezier(0.23,1,0.32,1) ${Math.min(i, 5) * 35}ms both`,
              }}>
                <div>
                  <span style={{ fontSize: 13, color: t.text }}>{inv.email}</span>
                  {inv.projects && (
                    <span style={{ fontSize: 11, color: t.textMuted, marginLeft: 8 }}>
                      + {inv.projects.name}
                    </span>
                  )}
                </div>
                <RoleBadge role={inv.role} />
                <span style={{ fontSize: 11, color: t.textMuted }}>
                  Expires {new Date(inv.expires_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                </span>
                <RemoveBtn onClick={() => handleCancelInvite(inv.id)} title="Cancel invite" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Invite modal */}
      {showInvite && org && (
        <InviteModal
          org={org}
          projects={projects}
          user={user}
          memberCount={members.length}
          maxMembers={maxMembers}
          onClose={() => setShowInvite(false)}
          onInviteSent={(inv) => setPendingInvites(prev => [inv, ...prev])}
        />
      )}
    </div>
  );
}

function Avatar({ name, url }) {
  const initial = (name?.[0] || '?').toUpperCase();
  return (
    <div style={{
      width: 28, height: 28, borderRadius: '50%',
      background: t.accent + '33', border: `1.5px solid ${t.accent}66`,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontSize: 11, fontWeight: 700, color: t.accent, overflow: 'hidden', flexShrink: 0,
    }}>
      {url
        ? <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} />
        : initial}
    </div>
  );
}

function RoleBadge({ role }) {
  const colors = {
    owner:       { bg: t.accent + '22', color: t.accent },
    admin:       { bg: '#5aa8f533', color: '#5aa8f5' },
    member:      { bg: t.surface3, color: t.textSub },
    copresenter: { bg: '#a8d94e22', color: '#a8d94e' },
    viewer:      { bg: t.surface3, color: t.textMuted },
  };
  const c = colors[role] ?? colors.member;
  return (
    <span style={{
      display: 'inline-block', padding: '2px 8px',
      background: c.bg, color: c.color,
      borderRadius: t.r.sm, fontSize: 11, fontWeight: 600,
    }}>
      {role}
    </span>
  );
}

function RoleSelect({ value, onChange }) {
  return (
    <select
      value={value}
      onChange={e => onChange(e.target.value)}
      style={{
        background: t.surface2, border: `1px solid ${t.border}`,
        borderRadius: t.r.sm, color: t.textSub,
        fontSize: 12, padding: '3px 6px',
        fontFamily: t.font, cursor: 'pointer',
      }}
    >
      <option value="admin">admin</option>
      <option value="member">member</option>
    </select>
  );
}

function RemoveBtn({ onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      title="Remove from org"
      style={{
        width: 24, height: 24,
        background: hov ? '#f5656533' : 'transparent',
        border: 'none', borderRadius: t.r.sm,
        color: hov ? '#f56565' : t.textMuted,
        fontSize: 13, cursor: 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        transition: t.trans,
      }}
    >
      ×
    </button>
  );
}

function SearchInput({ value, onChange }) {
  return (
    <input
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder="Search members…"
      style={{
        background: t.surface2, border: `1px solid ${t.border}`,
        borderRadius: t.r.lg, padding: '7px 12px',
        fontSize: 12, color: t.text, fontFamily: t.font, outline: 'none',
        width: 200,
      }}
      onFocus={e => { e.target.style.borderColor = t.accent; }}
      onBlur={e => { e.target.style.borderColor = t.border; }}
    />
  );
}

function InviteBtn({ onClick, atLimit }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      style={{
        padding: '8px 16px',
        background: atLimit ? t.surface2 : hov ? t.accentHover : t.accent,
        color: atLimit ? t.textMuted : '#000',
        border: atLimit ? `1px solid ${t.border}` : 'none',
        borderRadius: t.r.lg,
        fontSize: 13, fontWeight: 600, fontFamily: t.font,
        cursor: 'pointer',
        transform: pressed ? 'scale(0.97)' : 'scale(1)',
        transition: t.trans,
      }}
    >
      + Invite
    </button>
  );
}

function InviteModal({ org, projects, user, memberCount, maxMembers, onClose, onInviteSent }) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('member');
  const [projectId, setProjectId] = useState('');
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState('');
  const [pendingInv, setPendingInv] = useState(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const atLimit = maxMembers !== -1 && memberCount >= maxMembers;

  const handleInvite = async () => {
    if (!email.trim() || busy || atLimit) return;
    setBusy(true);
    setError('');

    // Check domain restriction if a project is selected
    if (projectId) {
      const { data: authSettings } = await supabase
        .from('project_auth_settings')
        .select('domain_restriction')
        .eq('project_id', projectId)
        .maybeSingle();
      const domains = authSettings?.domain_restriction;
      if (domains && domains.length > 0) {
        const emailDomain = email.trim().toLowerCase().split('@')[1];
        if (!emailDomain || !domains.includes(emailDomain)) {
          setError(`This project only allows invites from: ${domains.map(d => '@' + d).join(', ')}`);
          setBusy(false);
          return;
        }
      }
    }

    const token = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const { data: invData, error: err } = await supabase
      .from('invitations')
      .insert({
        token,
        email: email.trim().toLowerCase(),
        org_id: org.id,
        project_id: projectId || null,
        role,
        expires_at: expiresAt,
        created_by: user.id,
      })
      .select('id, email, role, expires_at, created_at, project_id, projects(name)')
      .single();
    if (err) { setError(err.message); setBusy(false); return; }
    const invLink = `${window.location.origin}/invite/${token}`;
    setLink(invLink);
    setPendingInv(invData);
    onInviteSent?.(invData);
    setBusy(false);
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(link).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => {});
  };

  return (
    <>
      <div onClick={onClose} style={{
        position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(0,0,0,0.6)',
        opacity: mounted ? 1 : 0,
        transition: 'opacity 200ms cubic-bezier(0.23,1,0.32,1)',
      }} />
      <div style={{
        position: 'fixed', top: '50%', left: '50%',
        transform: mounted ? 'translate(-50%, -50%) scale(1)' : 'translate(-50%, -50%) scale(0.97)',
        opacity: mounted ? 1 : 0,
        transition: 'opacity 200ms cubic-bezier(0.23,1,0.32,1), transform 200ms cubic-bezier(0.23,1,0.32,1)',
        zIndex: 101, width: 420,
        background: t.surface1, border: `1px solid ${t.border}`,
        borderRadius: t.r['2xl'], padding: '28px 24px 24px',
        fontFamily: t.font, display: 'flex', flexDirection: 'column', gap: 16,
      }}>
        <h3 style={{ fontSize: 17, fontWeight: 700, color: t.text, margin: 0 }}>
          Invite to {org.name}
        </h3>

        {atLimit ? (
          <>
            <div style={{
              background: '#f5656511', border: '1px solid #f5656533',
              borderRadius: t.r.lg, padding: '14px 16px',
            }}>
              <p style={{ fontSize: 13, fontWeight: 600, color: '#f56565', margin: '0 0 4px' }}>
                Member limit reached
              </p>
              <p style={{ fontSize: 12, color: t.textSub, margin: 0, lineHeight: 1.5 }}>
                Your plan allows {maxMembers} member{maxMembers !== 1 ? 's' : ''}.
                Upgrade to Pro for unlimited team members.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <ModalGhostBtn onClick={onClose}>Close</ModalGhostBtn>
              <ModalPrimaryBtn onClick={onClose} disabled={false}>Upgrade plan</ModalPrimaryBtn>
            </div>
          </>
        ) : !link ? (
          <>
            <ModalField label="Email address">
              <input
                type="email" value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="colleague@company.com"
                autoFocus
                style={inputStyle}
                onFocus={e => { e.target.style.borderColor = t.accent; }}
                onBlur={e => { e.target.style.borderColor = t.border; }}
              />
            </ModalField>

            <ModalField label="Org role">
              <select value={role} onChange={e => setRole(e.target.value)} style={inputStyle}>
                <option value="admin">admin</option>
                <option value="member">member</option>
              </select>
            </ModalField>

            {projects.length > 0 && (
              <ModalField label="Also add to project (optional)">
                <select value={projectId} onChange={e => setProjectId(e.target.value)} style={inputStyle}>
                  <option value="">— none —</option>
                  {projects.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </ModalField>
            )}

            {error && <p style={{ fontSize: 12, color: '#f56565', margin: 0 }}>{error}</p>}

            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 4 }}>
              <ModalGhostBtn onClick={onClose}>Cancel</ModalGhostBtn>
              <ModalPrimaryBtn onClick={handleInvite} disabled={!email.trim() || busy}>
                {busy ? 'Creating…' : 'Generate invite link'}
              </ModalPrimaryBtn>
            </div>
          </>
        ) : (
          <>
            <p style={{ fontSize: 13, color: t.textSub, margin: 0 }}>
              Share this link with <strong style={{ color: t.text }}>{email}</strong>. It expires in 7 days.
            </p>
            <div style={{
              background: t.surface2, border: `1px solid ${t.border}`,
              borderRadius: t.r.md, padding: '10px 12px',
              fontSize: 12, color: t.textSub, wordBreak: 'break-all',
            }}>
              {link}
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <ModalGhostBtn onClick={onClose}>Close</ModalGhostBtn>
              <ModalPrimaryBtn onClick={handleCopy} disabled={false}>
                {copied ? 'Copied!' : 'Copy link'}
              </ModalPrimaryBtn>
            </div>
          </>
        )}
      </div>
    </>
  );
}


const inputStyle = {
  background: t.surface2, border: `1px solid ${t.border}`,
  borderRadius: t.r.md, padding: '9px 12px',
  fontSize: 13, color: t.text, fontFamily: t.font, outline: 'none', width: '100%',
};

function ModalField({ label, children }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span style={{ fontSize: 12, fontWeight: 500, color: t.textSub }}>{label}</span>
      {children}
    </label>
  );
}

function ModalPrimaryBtn({ children, onClick, disabled }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <button onClick={onClick} disabled={disabled}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => { if (!disabled) setPressed(true); }}
      onMouseUp={() => setPressed(false)}
      style={{
        padding: '8px 18px', background: disabled ? t.surface3 : hov ? t.accentHover : t.accent,
        color: disabled ? t.textMuted : '#000', border: 'none', borderRadius: t.r.lg,
        fontSize: 13, fontWeight: 600, fontFamily: t.font,
        cursor: disabled ? 'default' : 'pointer',
        transform: pressed && !disabled ? 'scale(0.97)' : 'scale(1)',
        transition: t.trans,
      }}>
      {children}
    </button>
  );
}

function ModalGhostBtn({ children, onClick }) {
  const [hov, setHov] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <button onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => { setHov(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      style={{
        padding: '8px 16px', background: hov ? t.surface2 : 'transparent',
        color: t.textSub, border: `1px solid ${hov ? t.borderHover : t.border}`,
        borderRadius: t.r.lg, fontSize: 13, fontFamily: t.font,
        cursor: 'pointer',
        transform: pressed ? 'scale(0.97)' : 'scale(1)',
        transition: t.trans,
      }}>
      {children}
    </button>
  );
}
