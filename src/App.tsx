import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Menu, Loader2, Globe } from 'lucide-react';
import { auth, signInWithGoogle, signOutUser, testConnection } from './lib/firebase';
import {
  getUserProfile,
  saveUserProfile,
  listProjects,
  listCustomers,
  listEmailLogs,
  listSslChecks,
  listDeployments,
  listAndroidApps,
} from './lib/firestoreService';
import { navLabel } from './lib/i18n';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { Sidebar } from './components/Sidebar';
import { MotionSitesTemplateSystem } from './components/MotionSitesTemplateSystem';
import { HomeDashboardPage } from './pages/HomeDashboardPage';
import { CreateWebsitePage } from './pages/CreateWebsitePage';
import { AiGeneratorPage } from './pages/AiGeneratorPage';
import { LiveEditorPage } from './pages/LiveEditorPage';
import { CodeEditorPage } from './pages/CodeEditorPage';
import { MyProjectsPage } from './pages/MyProjectsPage';
import { DownloadPage } from './pages/DownloadPage';
import { SeoToolsPage } from './pages/SeoToolsPage';
import { GoogleBusinessPage } from './pages/GoogleBusinessPage';
import { DomainHostingPage } from './pages/DomainHostingPage';
import { SslCertificatePage } from './pages/SslCertificatePage';
import { AndroidBuilderPage } from './pages/AndroidBuilderPage';
import { PlayStorePage } from './pages/PlayStorePage';
import { CustomerManagementPage } from './pages/CustomerManagementPage';
import { CustomerEmailPage } from './pages/CustomerEmailPage';
import { SettingsLanguagePage } from './pages/SettingsLanguagePage';
import type {
  AndroidAppConfig,
  CustomerRecord,
  DashboardColor,
  DeploymentRecord,
  EmailLog,
  Language,
  NavId,
  Project,
  ServerHealth,
  SslCheck,
  UserProfile,
} from './types';

const DASH_COLOR_KEY = 'lakshmi_dashboard_color';
const DASH_AUTO_COLOR_KEY = 'lakshmi_dashboard_auto_color';
const DOWNLOAD_COUNT_KEY = 'lakshmi_download_count';

const ALL_DASH_COLORS: DashboardColor[] = [
  'purple',
  'purple-red',
  'green-yellow',
  'grey-brown',
  'sapphire',
  'emerald',
  'crimson',
];

function WorkspaceApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeNav, setActiveNav] = useState<NavId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [health, setHealth] = useState<ServerHealth | null>(null);
  const [dashColor, setDashColor] = useState<DashboardColor>(() => {
    try {
      const saved = localStorage.getItem(DASH_COLOR_KEY) as DashboardColor | null;
      if (saved && ALL_DASH_COLORS.includes(saved)) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'purple';
  });
  const [autoDashColor, setAutoDashColor] = useState<boolean>(() => {
    try {
      return localStorage.getItem(DASH_AUTO_COLOR_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [downloadCount, setDownloadCount] = useState<number>(() => {
    try {
      const n = Number(localStorage.getItem(DOWNLOAD_COUNT_KEY) || '0');
      return Number.isFinite(n) && n >= 0 ? n : 0;
    } catch {
      return 0;
    }
  });

  const [profile, setProfile] = useState<UserProfile>({
    ownerId: '',
    brandName: 'Software Developer Lakshmi',
    language: 'en',
    theme: 'plum',
  });
  const [isNewProfile, setIsNewProfile] = useState(true);

  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [emailLogs, setEmailLogs] = useState<EmailLog[]>([]);
  const [sslChecks, setSslChecks] = useState<SslCheck[]>([]);
  const [deployments, setDeployments] = useState<DeploymentRecord[]>([]);
  const [androidApps, setAndroidApps] = useState<AndroidAppConfig[]>([]);

  useEffect(() => {
    testConnection();
    fetch('/api/health')
      .then((r) => r.json())
      .then((data) => setHealth(data))
      .catch(() => setHealth({ ok: false, geminiConfigured: false, smtpConfigured: false }));
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', profile.theme || 'plum');
    document.documentElement.setAttribute('data-dash-color', dashColor);
    document.documentElement.setAttribute('lang', profile.language || 'en');
  }, [profile.theme, profile.language, dashColor]);

  useEffect(() => {
    if (!autoDashColor) return;
    const timer = window.setInterval(() => {
      setDashColor((prev) => {
        const idx = ALL_DASH_COLORS.indexOf(prev);
        const next = ALL_DASH_COLORS[(idx + 1) % ALL_DASH_COLORS.length];
        try {
          localStorage.setItem(DASH_COLOR_KEY, next);
        } catch {
          // ignore
        }
        return next;
      });
    }, 5000);
    return () => window.clearInterval(timer);
  }, [autoDashColor]);

  const handleChangeDashColor = (next: DashboardColor) => {
    setDashColor(next);
    try {
      localStorage.setItem(DASH_COLOR_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const handleToggleAutoDashColor = () => {
    setAutoDashColor((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(DASH_AUTO_COLOR_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleResetDashColor = () => {
    setAutoDashColor(false);
    setDashColor('purple');
    try {
      localStorage.setItem(DASH_AUTO_COLOR_KEY, 'false');
      localStorage.setItem(DASH_COLOR_KEY, 'purple');
    } catch {
      // ignore
    }
  };

  const incrementDownloadCount = () => {
    setDownloadCount((prev) => {
      const next = prev + 1;
      try {
        localStorage.setItem(DOWNLOAD_COUNT_KEY, String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const reloadAll = useCallback(async (uid: string) => {
    setLoadingData(true);
    try {
      const [
        prof,
        projList,
        custList,
        mailList,
        sslList,
        depList,
        appList,
      ] = await Promise.all([
        getUserProfile(uid),
        listProjects(uid),
        listCustomers(uid),
        listEmailLogs(uid),
        listSslChecks(uid),
        listDeployments(uid),
        listAndroidApps(uid),
      ]);
      if (prof) {
        setProfile(prof);
        setIsNewProfile(false);
      } else {
        setProfile({
          ownerId: uid,
          displayName: auth.currentUser?.displayName || 'Lakshmi',
          brandName: 'Software Developer Lakshmi',
          language: 'en',
          theme: 'plum',
          contactEmail: auth.currentUser?.email || '',
        });
        setIsNewProfile(true);
      }
      setProjects(projList);
      setCustomers(custList);
      setEmailLogs(mailList);
      setSslChecks(sslList);
      setDeployments(depList);
      setAndroidApps(appList);
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (user?.uid) {
      reloadAll(user.uid);
    } else {
      setProjects([]);
      setCustomers([]);
      setEmailLogs([]);
      setSslChecks([]);
      setDeployments([]);
      setAndroidApps([]);
    }
  }, [user?.uid, reloadAll]);

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in was cancelled or blocked. Please allow pop-ups and try again.');
    } finally {
      setIsSigningIn(false);
    }
  };

  const toggleLanguage = async () => {
    const nextLang: Language = profile.language === 'en' ? 'te' : 'en';
    const nextProfile: UserProfile = { ...profile, language: nextLang };
    setProfile(nextProfile);
    if (user?.uid) {
      try {
        await saveUserProfile(user.uid, nextProfile, isNewProfile);
        setIsNewProfile(false);
      } catch {
        // keep optimistic local toggle
      }
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-secondary)] gap-2.5 text-sm">
        <Loader2 className="w-5 h-5 animate-spin text-[var(--accent-gold)]" />
        <span>Loading Software Developer Lakshmi…</span>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthGate
        onSignIn={handleSignIn}
        isSigningIn={isSigningIn}
        error={authError}
        lang={profile.language}
        onToggleLang={() => setProfile((p) => ({ ...p, language: p.language === 'en' ? 'te' : 'en' }))}
      />
    );
  }

  const refresh = () => reloadAll(user.uid);
  const openProjectIn = (proj: Project, target: 'live-editor' | 'code-editor') => {
    setActiveProject(proj);
    setActiveNav(target);
  };

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Sidebar
        active={activeNav}
        onSelect={setActiveNav}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        brandName={profile.brandName}
        logoUrl={profile.logoUrl}
        lang={profile.language}
        onToggleLang={toggleLanguage}
        userEmail={user.email || ''}
        onSignOut={signOutUser}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact mobile top bar matching reference header */}
        <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between gap-2 px-3 py-2.5 bg-[var(--bg-sidebar)] border-b border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="p-2 -ml-1 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer shrink-0"
            aria-label="Open navigation menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-display text-sm font-semibold truncate flex-1 min-w-0">
            {navLabel(activeNav, profile.language)}
          </span>
          <button
            type="button"
            onClick={toggleLanguage}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-xs font-medium text-[var(--text-primary)] shrink-0 whitespace-nowrap cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-[var(--accent-gold)]" />
            <span>{profile.language === 'en' ? 'తెలుగు' : 'EN'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveNav('settings')}
            className="max-w-[104px] truncate px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--accent-gold)]/45 text-xs font-medium text-[var(--text-primary)] shrink-0 cursor-pointer"
          >
            {profile.displayName || user.displayName || user.email?.split('@')[0] || 'Account'}
          </button>
        </header>

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {loadingData && projects.length === 0 && customers.length === 0 ? (
            <div className="py-16 flex items-center justify-center gap-2.5 text-sm text-[var(--text-secondary)]">
              <Loader2 className="w-5 h-5 animate-spin text-[var(--accent-gold)]" />
              <span>Syncing workspace records…</span>
            </div>
          ) : (
            <>
              {activeNav === 'dashboard' && (
                <HomeDashboardPage
                  uid={user.uid}
                  health={health}
                  lang={profile.language}
                  projects={projects}
                  customers={customers}
                  activeProject={activeProject}
                  dashColor={dashColor}
                  autoDashColor={autoDashColor}
                  downloadCount={downloadCount}
                  onChangeDashColor={handleChangeDashColor}
                  onToggleAutoDashColor={handleToggleAutoDashColor}
                  onResetDashColor={handleResetDashColor}
                  onNavigate={setActiveNav}
                  onOpenProject={openProjectIn}
                  onIncrementDownload={incrementDownloadCount}
                  onReload={refresh}
                  onClearActiveProject={() => setActiveProject(null)}
                />
              )}
              {activeNav === 'free-templates' && (
                <MotionSitesTemplateSystem
                  uid={user.uid}
                  health={health}
                  onNavigate={setActiveNav}
                  onOpenProject={openProjectIn}
                  onReload={refresh}
                  onIncrementDownload={incrementDownloadCount}
                />
              )}
              {activeNav === 'create' && (
                <CreateWebsitePage
                  uid={user.uid}
                  lang={profile.language}
                  health={health}
                  onCreated={async (p) => {
                    await refresh();
                    setActiveProject(p);
                  }}
                  onOpenEditor={(p) => openProjectIn(p, 'code-editor')}
                />
              )}
              {activeNav === 'ai-generator' && (
                <AiGeneratorPage
                  uid={user.uid}
                  lang={profile.language}
                  health={health}
                  onCreated={async () => { await refresh(); }}
                  onOpenEditor={(p) => openProjectIn(p, 'code-editor')}
                />
              )}
              {activeNav === 'live-editor' && (
                <LiveEditorPage
                  uid={user.uid}
                  projects={projects}
                  activeProject={activeProject}
                  health={health}
                  onSelectProject={setActiveProject}
                  onReload={refresh}
                />
              )}
              {activeNav === 'code-editor' && (
                <CodeEditorPage
                  uid={user.uid}
                  projects={projects}
                  activeProject={activeProject}
                  onSelectProject={setActiveProject}
                  onReload={refresh}
                />
              )}
              {activeNav === 'projects' && (
                <MyProjectsPage
                  uid={user.uid}
                  projects={projects}
                  onReload={refresh}
                  onCreateNew={() => setActiveNav('create')}
                  onOpenProject={openProjectIn}
                />
              )}
              {activeNav === 'download' && (
                <DownloadPage
                  projects={projects}
                  onReload={refresh}
                  onNavigate={setActiveNav}
                />
              )}
              {activeNav === 'seo' && <SeoToolsPage projects={projects} health={health} onReload={refresh} />}
              {activeNav === 'gbp' && <GoogleBusinessPage uid={user.uid} />}
              {activeNav === 'hosting' && (
                <DomainHostingPage
                  uid={user.uid}
                  projects={projects}
                  deployments={deployments}
                  onReload={refresh}
                  onNavigate={setActiveNav}
                  onIncrementDownload={incrementDownloadCount}
                />
              )}
              {activeNav === 'ssl' && (
                <SslCertificatePage
                  uid={user.uid}
                  sslChecks={sslChecks}
                  adminEmail={user.email || ''}
                  onNavigate={setActiveNav}
                  onReload={refresh}
                />
              )}
              {activeNav === 'android' && (
                <AndroidBuilderPage
                  uid={user.uid}
                  apps={androidApps}
                  onNavigate={setActiveNav}
                  onReload={refresh}
                />
              )}
              {activeNav === 'play-store' && (
                <PlayStorePage apps={androidApps} onNavigate={setActiveNav} onReload={refresh} />
              )}
              {activeNav === 'customers' && (
                <CustomerManagementPage
                  uid={user.uid}
                  customers={customers}
                  projects={projects}
                  health={health}
                  adminEmail={user.email || ''}
                  onNavigate={setActiveNav}
                  onReload={refresh}
                />
              )}
              {activeNav === 'emails' && (
                <CustomerEmailPage
                  uid={user.uid}
                  adminEmail={user.email || ''}
                  emailLogs={emailLogs}
                  health={health}
                  onReload={refresh}
                />
              )}
              {activeNav === 'settings' && (
                <SettingsLanguagePage
                  uid={user.uid}
                  userEmail={user.email || ''}
                  profile={profile}
                  isNewProfile={isNewProfile}
                  health={health}
                  onSaved={(next) => {
                    setProfile(next);
                    setIsNewProfile(false);
                  }}
                  onSignOut={signOutUser}
                  onNavigate={setActiveNav}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}
