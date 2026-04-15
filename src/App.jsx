// src/App.jsx
import { BrowserRouter, Routes, Route, Navigate, useParams, Outlet } from 'react-router-dom';
import { AuthContextProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { t } from './tokens';

// Pages & layouts
import LandingPage  from './pages/LandingPage';
import AuthPage     from './pages/AuthPage';
import OrgsPage     from './pages/OrgsPage';
import AppShell     from './layouts/AppShell';
import OrgLayout    from './layouts/OrgLayout';
import OrgDashboard from './pages/OrgDashboard';
import ProjectView  from './pages/ProjectView';
import ViewerPage   from './components/ViewerPage';
import OnboardingPage from './pages/OnboardingPage';
import OrgMembers    from './pages/OrgMembers';
import InvitePage    from './pages/InvitePage';
import OrgSettings     from './pages/OrgSettings';
import ProjectSettings from './pages/ProjectSettings';
import ProjectLayout   from './layouts/ProjectLayout';
import GeneratedViewer      from './components/GeneratedViewer';
import CreateDeckPage       from './pages/CreateDeckPage';
import CreateTemplatePage   from './pages/CreateTemplatePage';
import BillingPage          from './pages/BillingPage';
import DesignSystemPage     from './pages/DesignSystemPage';
import ServiceSkillsPage   from './pages/ServiceSkillsPage';
import SkillsPage          from './pages/SkillsPage';
import TemplateBuilder     from './pages/TemplateBuilder';
import TemplateFillPage    from './pages/TemplateFillPage';
import TemplatePreviewPage from './pages/TemplatePreviewPage';
import PresentationFillPage from './pages/PresentationFillPage';

// Redirects /viewer/:slug → /p/:slug for backward compatibility
function ViewerRedirect() {
  const { slug } = useParams();
  return <Navigate to={`/p/${slug}`} replace />;
}

// Gate for /app/* — redirects to /login if not authenticated
function AppRoute() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        <div style={{
          width: 18, height: 18, borderRadius: '50%',
          border: `1.5px solid ${t.border}`, borderTopColor: t.accent,
          animation: 'spin 0.7s linear infinite',
        }} />
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;

  return <Outlet />;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthContextProvider>
        <ThemeProvider>
          <Routes>
            {/* Public */}
            <Route path="/"             element={<LandingPage />} />
            <Route path="/login"        element={<AuthPage />} />
            <Route path="/p/:slug"      element={<ViewerPage />} />
            <Route path="/g/:slug"      element={<GeneratedViewer />} />
            <Route path="/viewer/:slug" element={<ViewerRedirect />} />
            <Route path="/invite/:token" element={<InvitePage />} />

            {/* Protected /app/* */}
            <Route element={<AppRoute />}>
              <Route path="/app"     element={<OrgsPage />} />
              <Route path="/app/new" element={<OnboardingPage />} />

              {/* Full-screen editor pages — no AppShell header */}
              <Route path="/app/:orgSlug/:projectSlug/templates/:templateSlug"       element={<TemplateBuilder />} />
              <Route path="/app/:orgSlug/:projectSlug/presentations/:presentationId" element={<PresentationFillPage />} />

              <Route element={<AppShell />}>
                <Route path="/app/dev/design-system"   element={<DesignSystemPage />} />
                <Route path="/app/dev/service-skills" element={<ServiceSkillsPage />} />
                <Route path="/app/:orgSlug" element={<OrgLayout />}>
                  <Route index           element={<OrgDashboard />} />
                  <Route path="members"  element={<OrgMembers />} />
                  <Route path="skills"   element={<SkillsPage />} />
                  <Route path="billing"  element={<BillingPage />} />
                  <Route path="settings" element={<OrgSettings />} />
                </Route>
                <Route path="/app/:orgSlug/:projectSlug" element={<ProjectLayout />}>
                  <Route index           element={<ProjectView />} />
                  <Route path="skills"   element={<SkillsPage />} />
                  <Route path="settings" element={<ProjectSettings />} />
                  <Route path="create"   element={<CreateDeckPage />} />
                  <Route path="create-template" element={<CreateTemplatePage />} />
                  <Route path="templates/:templateSlug/fill"     element={<TemplateFillPage />} />
                  <Route path="templates/:templateSlug/preview"  element={<TemplatePreviewPage />} />
                </Route>
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ThemeProvider>
      </AuthContextProvider>
    </BrowserRouter>
  );
}
