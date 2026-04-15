// src/pages/ServiceSkillsPage.jsx
import { t } from '../tokens';
import SkillsManager from '../components/SkillsManager';

const SERVICE_LEVELS = [
  { level: 'service', ownerId: null, label: 'Service', editable: true },
];

export default function ServiceSkillsPage() {
  return (
    <div style={{ flex: 1, display: 'flex', justifyContent: 'center', padding: '60px 24px 80px' }}>
      <div style={{ width: '100%', maxWidth: 640, fontFamily: t.font }}>
        <p style={{
          fontSize: 11, fontWeight: 600, color: t.textMuted,
          textTransform: 'uppercase', letterSpacing: '0.1em', margin: '0 0 8px',
        }}>
          Admin · Development
        </p>
        <h1 style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em', color: t.text, margin: '0 0 8px' }}>
          Service skills
        </h1>
        <p style={{ fontSize: 13, color: t.textMuted, margin: '0 0 32px', lineHeight: 1.5 }}>
          Service skills are invisible to users and apply globally to all Claude generations across the platform.
        </p>
        <SkillsManager levels={SERVICE_LEVELS} />
      </div>
    </div>
  );
}
