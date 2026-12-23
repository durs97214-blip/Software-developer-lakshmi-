import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Save,
  Download,
  ArrowRight,
  Trash2,
  LayoutGrid,
  SlidersHorizontal,
  Palette,
  Sparkles,
  Smartphone,
  Wrench,
  KeyRound,
  ClipboardCheck,
  History,
  Rocket,
  Terminal,
  RefreshCw,
  FolderOpen,
  Plus,
  Check,
  Copy,
  Upload,
  Loader2,
} from 'lucide-react';
import { GoldButton, FieldLabel, NoticeBanner, inputCls } from '../components/ui';
import { createAndroidApp, updateAndroidApp, deleteOwnedDoc } from '../lib/firestoreService';
import { downloadAndroidStarterZip } from '../lib/zipExport';
import type { AndroidAppConfig, NavId } from '../types';

type BuilderTab =
  | 'dashboard'
  | 'config'
  | 'icon'
  | 'splash'
  | 'preview'
  | 'apk'
  | 'aab'
  | 'testing'
  | 'history'
  | 'downloads'
  | 'release';

type QaState = 'untested' | 'pass' | 'attention';

interface ToolchainStatus {
  java: { available: boolean; detail: string };
  gradle: { available: boolean; detail: string };
  androidSdk: { available: boolean; detail: string };
  checkedAt?: string;
}

interface BinaryRecord {
  id: string;
  type: 'apk' | 'aab';
  name: string;
  sizeBytes: number;
  sha256: string;
  appName: string;
  verifiedAt: string;
}

interface BuilderMeta {
  stepsDone: number[];
  qaChecks: Record<number, QaState>;
  debugApk: BinaryRecord | null;
  signedAab: BinaryRecord | null;
  history: BinaryRecord[];
  iconBg: string;
  splashBg: string;
  localBuildAccepted?: boolean;
}

const META_STORAGE_KEY = 'lakshmi_android_builder_meta_v1';

const TABS: { id: BuilderTab; label: string; icon: typeof LayoutGrid }[] = [
  { id: 'dashboard', label: 'Dashboard & Apps', icon: LayoutGrid },
  { id: 'config', label: 'App Configuration', icon: SlidersHorizontal },
  { id: 'icon', label: 'Icon Designer', icon: Palette },
  { id: 'splash', label: 'Splash Designer', icon: Sparkles },
  { id: 'preview', label: 'App Preview', icon: Smartphone },
  { id: 'apk', label: 'Build APK', icon: Wrench },
  { id: 'aab', label: 'Build AAB & Signing', icon: KeyRound },
  { id: 'testing', label: 'Testing Center', icon: ClipboardCheck },
  { id: 'history', label: 'Build History', icon: History },
  { id: 'downloads', label: 'Download Center', icon: Download },
  { id: 'release', label: 'Release Prep', icon: Rocket },
];

const WORKFLOW_10: { num: string; label: string; tab: BuilderTab }[] = [
  { num: '01', label: 'Enter HTTPS website URL', tab: 'config' },
  { num: '02', label: 'Configure app name & package ID', tab: 'config' },
  { num: '03', label: 'Design app icon & splash screen', tab: 'icon' },
  { num: '04', label: 'Generate Kotlin Android Studio ZIP', tab: 'downloads' },
  { num: '05', label: 'Build Debug APK in Android Studio', tab: 'apk' },
  { num: '06', label: 'Test APK on real Android phone', tab: 'testing' },
  { num: '07', label: 'Fix any build, runtime, or layout issues', tab: 'testing' },
  { num: '08', label: 'Create & back up local release keystore', tab: 'aab' },
  { num: '09', label: 'Build Signed Release APK / AAB', tab: 'aab' },
  { num: '10', label: 'Verify artifacts, save history & sync Play', tab: 'release' },
];

const QA_ITEMS_14 = [
  'HTTPS website loads without SSL warning',
  'App icon displays sharply on launcher',
  'Splash screen transitions smoothly to home',
  'Hardware Back button navigates history',
  'External tel: / WhatsApp / mailto: links open',
  'No horizontal scroll on 360px phones',
  'Forms & keyboards behave cleanly',
  'Images & SVGs render clearly on mobile data',
  'Pull-to-refresh or reload works properly',
  'Offline error screen shows when disconnected',
  'Status bar / navigation bar colors match theme',
  'App rotation does not crash or lose state',
  'Cold launch speed feels responsive',
  'Clean uninstall & reinstall verified',
];

function defaultMeta(): BuilderMeta {
  return {
    stepsDone: [0, 1, 2],
    qaChecks: {},
    debugApk: null,
    signedAab: null,
    history: [],
    iconBg: '#140d23',
    splashBg: '#0c0716',
  };
}

function loadMeta(): BuilderMeta {
  try {
    const raw = localStorage.getItem(META_STORAGE_KEY);
    if (!raw) return defaultMeta();
    return { ...defaultMeta(), ...(JSON.parse(raw) as Partial<BuilderMeta>) };
  } catch {
    return defaultMeta();
  }
}

function persistMeta(next: BuilderMeta) {
  try {
    localStorage.setItem(META_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

async function sha256Hex(file: File): Promise<string> {
  try {
    const buf = await file.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return 'unavailable';
  }
}

function DeleteAction({
  confirming,
  onOpen,
  onAccept,
  onCancel,
  prompt = 'Delete?',
  label = 'Delete',
  busy = false,
  className = '',
}: {
  confirming: boolean;
  onOpen: () => void;
  onAccept: () => void;
  onCancel: () => void;
  prompt?: string;
  label?: string;
  busy?: boolean;
  className?: string;
}) {
  if (confirming) {
    return (
      <div className={`inline-flex items-center gap-2 rounded-lg border border-rose-500/50 bg-rose-950/60 px-3 py-2 text-xs shrink-0 ${className}`}>
        <span className="text-rose-200">{prompt}</span>
        <button
          type="button"
          disabled={busy}
          onClick={onAccept}
          className="rounded bg-rose-600 px-2.5 py-1 font-medium text-white hover:bg-rose-500 disabled:opacity-60 cursor-pointer"
        >
          {busy ? 'Deleting...' : 'Accept Delete'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded border border-[var(--border-subtle)] px-2.5 py-1 text-[var(--text-secondary)] hover:text-white cursor-pointer"
        >
          Cancel
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/45 bg-rose-950/40 px-4 py-2 text-xs sm:text-sm font-medium text-rose-300 hover:bg-rose-900/50 cursor-pointer transition-colors shrink-0 ${className}`}
    >
      <Trash2 className="w-4 h-4" />
      {label}
    </button>
  );
}

export function AndroidBuilderPage({
  uid,
  apps,
  onNavigate,
  onReload,
}: {
  uid: string;
  apps: AndroidAppConfig[];
  onNavigate: (id: NavId) => void;
  onReload: () => Promise<void>;
}) {
  const [activeTab, setActiveTab] = useState<BuilderTab>('dashboard');
  const [editingId, setEditingId] = useState<string | null>(apps[0]?.id || null);

  // Active form state
  const [appName, setAppName] = useState(apps[0]?.appName || 'Lakshmi Store');
  const [packageName, setPackageName] = useState(apps[0]?.packageName || 'com.lakshmi.store');
  const [versionName, setVersionName] = useState(apps[0]?.versionName || '1.0.0');
  const [versionCode, setVersionCode] = useState(String(apps[0]?.versionCode || 1));
  const [startUrl, setStartUrl] = useState(apps[0]?.startUrl || 'https://example.com');
  const [primaryColor, setPrimaryColor] = useState(apps[0]?.primaryColor || '#eab308');
  const [splashText, setSplashText] = useState(apps[0]?.splashText || 'Welcome');
  const [previewMode, setPreviewMode] = useState<'app' | 'splash'>('splash');

  const [meta, setMeta] = useState<BuilderMeta>(() => loadMeta());
  const [toolchain, setToolchain] = useState<ToolchainStatus | null>(null);
  const [checkingToolchain, setCheckingToolchain] = useState(false);
  const [saving, setSaving] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  // Inline confirmation states (no window.alert/confirm)
  const [confirmHeaderDelete, setConfirmHeaderDelete] = useState(false);
  const [confirmToolchainDelete, setConfirmToolchainDelete] = useState(false);
  const [confirmWorkflowDelete, setConfirmWorkflowDelete] = useState(false);
  const [confirmAppsDelete, setConfirmAppsDelete] = useState(false);
  const [confirmAppId, setConfirmAppId] = useState<string | null>(null);
  const [confirmTabDelete, setConfirmTabDelete] = useState<string | null>(null);

  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  const updateMeta = (patch: Partial<BuilderMeta>) => {
    setMeta((prev) => {
      const next = { ...prev, ...patch };
      persistMeta(next);
      return next;
    });
  };

  const fetchToolchain = useCallback(async () => {
    setCheckingToolchain(true);
    try {
      const res = await fetch('/api/android/toolchain');
      const data = await res.json();
      if (data?.ok) {
        setToolchain({
          java: data.java,
          gradle: data.gradle,
          androidSdk: data.androidSdk,
          checkedAt: data.checkedAt,
        });
      }
    } catch {
      setToolchain({
        java: { available: false, detail: 'Unable to reach server check' },
        gradle: { available: false, detail: 'Unable to reach server check' },
        androidSdk: { available: false, detail: 'Unable to reach server check' },
      });
    } finally {
      setCheckingToolchain(false);
    }
  }, []);

  useEffect(() => {
    void fetchToolchain();
  }, [fetchToolchain]);

  const loadAppIntoForm = (app: AndroidAppConfig) => {
    setEditingId(app.id);
    setAppName(app.appName);
    setPackageName(app.packageName);
    setVersionName(app.versionName);
    setVersionCode(String(app.versionCode));
    setStartUrl(app.startUrl || 'https://example.com');
    setPrimaryColor(app.primaryColor || '#eab308');
    setSplashText(app.splashText || 'Welcome');
    setNotice({ type: 'info', message: `Loaded "${app.appName}" into the builder.` });
  };

  const startNewApp = () => {
    setEditingId(null);
    setAppName('');
    setPackageName('com.lakshmi.newapp');
    setVersionName('1.0.0');
    setVersionCode('1');
    setStartUrl('https://');
    setPrimaryColor('#eab308');
    setSplashText('Welcome');
    setActiveTab('config');
  };

  const initials =
    appName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join('') || 'LA';

  const configValid =
    appName.trim().length > 0 &&
    /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/.test(packageName.trim()) &&
    /^https:\/\//i.test(startUrl.trim());

  const qaStats = useMemo(() => {
    const passed = QA_ITEMS_14.filter((_, i) => meta.qaChecks[i] === 'pass').length;
    const attention = QA_ITEMS_14.filter((_, i) => meta.qaChecks[i] === 'attention').length;
    return { passed, attention };
  }, [meta.qaChecks]);

  const handleSave = async (downloadAfter = false) => {
    if (!appName.trim() || !/^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/.test(packageName.trim())) {
      setNotice({
        type: 'error',
        message: 'Enter an app name and valid lowercase package ID (for example, com.lakshmi.store).',
      });
      return;
    }
    setSaving(true);
    setNotice(null);
    const payload = {
      appName: appName.trim(),
      packageName: packageName.trim(),
      versionName: versionName.trim() || '1.0.0',
      versionCode: Math.max(1, Number(versionCode) || 1),
      startUrl: startUrl.trim(),
      primaryColor,
      splashText: splashText.trim(),
      status: (downloadAfter ? 'starter_exported' : 'configured') as AndroidAppConfig['status'],
    };
    try {
      if (editingId && apps.some((a) => a.id === editingId)) {
        await updateAndroidApp(editingId, payload);
      } else {
        const newId = await createAndroidApp(uid, payload);
        setEditingId(newId);
      }
      await onReload();
      if (downloadAfter) {
        await downloadAndroidStarterZip(payload);
        if (!meta.stepsDone.includes(3)) {
          updateMeta({ stepsDone: [...meta.stepsDone, 3].sort((a, b) => a - b) });
        }
        setNotice({
          type: 'success',
          message: 'Kotlin Android Studio ZIP exported. Open it in Android Studio to compile a real signed APK or AAB.',
        });
      } else {
        setNotice({ type: 'success', message: `Saved "${payload.appName}" configuration.` });
      }
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Save failed.' });
    } finally {
      setSaving(false);
    }
  };

  const handleInspectBinary = async (type: 'apk' | 'aab', file: File | undefined) => {
    if (!file) return;
    const expected = `.${type}`;
    if (!file.name.toLowerCase().endsWith(expected)) {
      setNotice({ type: 'error', message: `Please select a valid ${expected.toUpperCase()} file.` });
      return;
    }
    setInspecting(true);
    setNotice(null);
    try {
      const sha256 = await sha256Hex(file);
      const record: BinaryRecord = {
        id: `${type}_${Date.now()}`,
        type,
        name: file.name,
        sizeBytes: file.size,
        sha256,
        appName: appName.trim() || 'Android App',
        verifiedAt: new Date().toLocaleString(),
      };
      updateMeta({
        [type === 'apk' ? 'debugApk' : 'signedAab']: record,
        history: [record, ...meta.history].slice(0, 20),
      });
      setNotice({
        type: 'success',
        message: `Recorded ${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB). Note: upload keystore signatures are verified in Android Studio / Google Play Console.`,
      });
    } finally {
      setInspecting(false);
    }
  };

  const handleDeleteApp = async (app: AndroidAppConfig) => {
    setDeletingBusy(true);
    try {
      await deleteOwnedDoc('androidApps', app.id);
      await onReload();
      if (editingId === app.id) {
        setEditingId(null);
      }
      setConfirmAppId(null);
      setNotice({ type: 'success', message: `Deleted "${app.appName}".` });
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Delete failed.' });
    } finally {
      setDeletingBusy(false);
    }
  };

  const handleDeleteAllApps = async () => {
    if (apps.length === 0) {
      setConfirmAppsDelete(false);
      setConfirmHeaderDelete(false);
      updateMeta({ stepsDone: [], qaChecks: {}, debugApk: null, signedAab: null, history: [] });
      setNotice({ type: 'info', message: 'Cleared local workflow progress and build history.' });
      return;
    }
    setDeletingBusy(true);
    try {
      await Promise.all(apps.map((a) => deleteOwnedDoc('androidApps', a.id)));
      await onReload();
      setEditingId(null);
      setConfirmAppsDelete(false);
      setConfirmHeaderDelete(false);
      setNotice({ type: 'success', message: `Deleted ${apps.length} saved Android app(s).` });
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Delete failed.' });
    } finally {
      setDeletingBusy(false);
    }
  };

  const copyCommand = (cmd: string) => {
    navigator.clipboard?.writeText(cmd);
    setCopiedCmd(cmd);
    setTimeout(() => setCopiedCmd(null), 1600);
  };

  const workflowPct = Math.round((meta.stepsDone.length / WORKFLOW_10.length) * 100);

  return (
    <div className="space-y-5 max-w-5xl">
      {/* Header matching screenshot */}
      <div className="space-y-3.5">
        <div className="space-y-1.5 max-w-2xl">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#fde047]">
            Real Kotlin Android Studio Project · Hardened WebView · APK &amp; AAB Verification
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.12] text-[var(--text-primary)]">
            Real Android App Builder
          </h1>
          <p className="text-sm sm:text-base leading-relaxed text-[var(--text-secondary)]">
            Convert your website into a production Kotlin Android Studio project with multi-density icons, HTTPS security hardening, real APK/AAB binary verification, and direct Play Store Assistant sync.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave(false)}
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] hover:border-[#eab308]/60 hover:text-[#fde047] cursor-pointer"
          >
            <Save className="w-4 h-4" />
            Save App
          </button>

          <GoldButton disabled={saving} onClick={() => void handleSave(true)} className="px-4 py-2.5 text-sm font-semibold">
            <Download className="w-4 h-4" />
            Download Kotlin ZIP
          </GoldButton>

          <button
            type="button"
            onClick={() => onNavigate('play-store')}
            className="inline-flex items-center gap-2 rounded-lg border border-[#eab308]/55 bg-[#2a1545]/75 px-4 py-2.5 text-sm font-medium text-[#fde047] hover:bg-[#3a1d5e] cursor-pointer"
          >
            Continue to Play Store Assistant
            <ArrowRight className="w-4 h-4" />
          </button>

          <DeleteAction
            confirming={confirmHeaderDelete}
            onOpen={() => setConfirmHeaderDelete(true)}
            onAccept={() => void handleDeleteAllApps()}
            onCancel={() => setConfirmHeaderDelete(false)}
            prompt={apps.length > 0 ? `Delete all ${apps.length} app(s)?` : 'Reset builder?'}
            busy={deletingBusy}
            className="py-2.5"
          />
        </div>
      </div>

      {notice && <NoticeBanner type={notice.type} message={notice.message} onClose={() => setNotice(null)} />}

      {/* 11-Tab Grid matching screenshot */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[#0b0714]/90 p-2.5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center justify-center sm:justify-start gap-2 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-medium cursor-pointer transition-colors ${
                active
                  ? 'bg-[#facc15] text-[#1a0f2e] font-semibold shadow-sm'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: DASHBOARD & APPS */}
      {activeTab === 'dashboard' && (
        <div className="space-y-5">
          {/* 4 KPI Cards (2×2 on mobile, 4-col on desktop) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-1">
              <div className="text-xs text-[var(--text-secondary)]">Config Readiness</div>
              <div className={`text-xl font-bold ${configValid ? 'text-emerald-400' : 'text-amber-300'}`}>
                {configValid ? 'Valid' : 'Incomplete'}
              </div>
              <div className="text-[11px] font-mono text-[var(--text-muted)] truncate">{packageName || '—'}</div>
            </div>

            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-1">
              <div className="text-xs text-[var(--text-secondary)]">Verified Debug APK</div>
              <div className={`text-lg font-bold truncate ${meta.debugApk ? 'text-emerald-400' : 'text-[var(--text-primary)]'}`}>
                {meta.debugApk ? meta.debugApk.name : 'Not Built Yet'}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {meta.debugApk ? `${(meta.debugApk.sizeBytes / (1024 * 1024)).toFixed(2)} MB` : 'Build in Android Studio'}
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-1">
              <div className="text-xs text-[var(--text-secondary)]">Verified Signed AAB</div>
              <div className={`text-lg font-bold truncate ${meta.signedAab ? 'text-emerald-400' : 'text-[#fde047]'}`}>
                {meta.signedAab ? meta.signedAab.name : 'Not Built Yet'}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {meta.signedAab ? `${(meta.signedAab.sizeBytes / (1024 * 1024)).toFixed(2)} MB` : 'Required for Play Store'}
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-1">
              <div className="text-xs text-[var(--text-secondary)]">Android QA Tests</div>
              <div className="text-xl font-bold text-[#fde047] tabular-nums">
                {qaStats.passed} / {QA_ITEMS_14.length}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">{qaStats.attention} needs attention</div>
            </div>
          </div>

          {/* Build Workflow Progress Bar */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>Build Workflow</span>
              <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                {meta.stepsDone.length} / {WORKFLOW_10.length}
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-[var(--bg-canvas)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#facc15] transition-all duration-300"
                style={{ width: `${workflowPct}%` }}
              />
            </div>
          </div>

          {/* Live Server Android Build Toolchain Check */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Terminal className="w-5 h-5 text-[#fde047] shrink-0 mt-1" />
                <div>
                  <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                    Live Server Android Build Toolchain Check
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Honest runtime inspection — never fabricates APKs or claims a build succeeded without real binaries.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={checkingToolchain}
                  onClick={() => void fetchToolchain()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[#eab308]/60 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${checkingToolchain ? 'animate-spin' : ''}`} />
                  Re-check Server
                </button>
                <DeleteAction
                  confirming={confirmToolchainDelete}
                  onOpen={() => setConfirmToolchainDelete(true)}
                  onAccept={() => {
                    setToolchain(null);
                    setConfirmToolchainDelete(false);
                    setNotice({ type: 'info', message: 'Cleared cached toolchain check result.' });
                  }}
                  onCancel={() => setConfirmToolchainDelete(false)}
                  prompt="Clear check?"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              {[
                { label: 'Java JDK', info: toolchain?.java },
                { label: 'Gradle CLI', info: toolchain?.gradle },
                { label: 'Android SDK (ANDROID_HOME)', info: toolchain?.androidSdk },
              ].map((row) => (
                <div
                  key={row.label}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3 text-xs space-y-0.5"
                >
                  <div className="text-[var(--text-secondary)]">{row.label}</div>
                  <div
                    className={`font-semibold ${
                      row.info?.available
                        ? 'text-emerald-400'
                        : meta.localBuildAccepted
                        ? 'text-sky-300'
                        : 'text-[#fde047]'
                    }`}
                  >
                    {checkingToolchain
                      ? 'Checking...'
                      : row.info
                      ? row.info.available
                        ? row.info.detail
                        : `${row.info.detail}${meta.localBuildAccepted ? ' — Accepted Local Build Mode' : ''}`
                      : 'Cleared — click Re-check Server'}
                  </div>
                </div>
              ))}
            </div>

            {meta.localBuildAccepted ? (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/25 p-4 space-y-3 text-xs sm:text-sm text-emerald-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2 font-semibold text-emerald-300">
                    <Check className="w-4 h-4 shrink-0" />
                    Local Android Studio Build Mode Accepted
                  </div>
                  <button
                    type="button"
                    onClick={() => updateMeta({ localBuildAccepted: false })}
                    className="text-xs text-[var(--text-secondary)] hover:text-white underline cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
                <p className="text-xs leading-relaxed text-emerald-100/85">
                  This cloud container only runs the web app (no Java/Gradle/SDK installed here). Download the Kotlin Android Studio ZIP below, compile locally with <span className="font-mono text-[#fde047]">./gradlew assembleDebug</span> or <span className="font-mono text-[#fde047]">bundleRelease</span>, then verify your APK/AAB or complete checks inside Testing Center.
                </p>
                <div className="flex flex-wrap gap-2">
                  <GoldButton
                    onClick={() => void handleSave(true)}
                    className="!px-3.5 !py-2 !min-h-[38px] !text-xs"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Android Studio ZIP
                  </GoldButton>
                  <button
                    type="button"
                    onClick={() => setActiveTab('testing')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/45 bg-emerald-950/40 px-3.5 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/50 cursor-pointer"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" />
                    Open Testing Center
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-amber-500/35 bg-amber-950/20 p-4 space-y-3 text-xs sm:text-sm leading-relaxed text-amber-200">
                <p>
                  Android SDK / Gradle build toolchain is not installed in this cloud web container. Download the complete production Android Studio Kotlin ZIP and compile/sign real Debug APK, Release APK, and Signed AAB locally in Android Studio, then verify the generated binary here.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      updateMeta({ localBuildAccepted: true });
                      setNotice({
                        type: 'success',
                        message: 'Accepted Local Android Studio Build Mode. Download the Kotlin ZIP to build APK/AAB locally.',
                      });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer transition-colors"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Accept Local Build Mode
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSave(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#eab308]/60 bg-[#261742] px-3.5 py-2 text-xs font-semibold text-[#fde047] hover:bg-[#321e56] cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Kotlin ZIP
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 10-Step Production Android Build Workflow */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2.5">
              <div>
                <h2 className="text-lg sm:text-xl font-semibold text-[var(--text-primary)]">
                  10-Step Production Android Build Workflow
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Follow each step from website URL conversion to local signed AAB verification.
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-semibold text-[#fde047] tabular-nums">
                  {meta.stepsDone.length}/{WORKFLOW_10.length}
                </span>
                <DeleteAction
                  confirming={confirmWorkflowDelete}
                  onOpen={() => setConfirmWorkflowDelete(true)}
                  onAccept={() => {
                    updateMeta({ stepsDone: [] });
                    setConfirmWorkflowDelete(false);
                  }}
                  onCancel={() => setConfirmWorkflowDelete(false)}
                  prompt="Reset steps?"
                />
              </div>
            </div>

            <div className="space-y-2">
              {WORKFLOW_10.map((s, idx) => {
                const done = meta.stepsDone.includes(idx);
                return (
                  <div
                    key={s.num}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs sm:text-sm"
                  >
                    <label className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={done}
                        onChange={() =>
                          updateMeta({
                            stepsDone: done
                              ? meta.stepsDone.filter((i) => i !== idx)
                              : [...meta.stepsDone, idx].sort((a, b) => a - b),
                          })
                        }
                        className="accent-[#facc15] w-4 h-4 rounded shrink-0"
                      />
                      <span className="font-mono text-[#fde047] shrink-0">{s.num}</span>
                      <span className={`truncate ${done ? 'text-[var(--text-primary)] font-medium' : 'text-[var(--text-secondary)]'}`}>
                        {s.label}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setActiveTab(s.tab)}
                      className="text-xs font-semibold text-[#fde047] hover:underline shrink-0 cursor-pointer"
                    >
                      Open
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* My Android Apps Card */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <FolderOpen className="w-5 h-5 text-[#fde047]" />
                <h2 className="text-lg font-semibold text-[var(--text-primary)]">My Android Apps</h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <GoldButton onClick={startNewApp} className="px-4 py-2 text-xs sm:text-sm font-semibold">
                  <Plus className="w-4 h-4" />
                  Create New App
                </GoldButton>
                <DeleteAction
                  confirming={confirmAppsDelete}
                  onOpen={() => setConfirmAppsDelete(true)}
                  onAccept={() => void handleDeleteAllApps()}
                  onCancel={() => setConfirmAppsDelete(false)}
                  prompt={apps.length > 0 ? `Delete all ${apps.length}?` : 'Clear progress?'}
                  busy={deletingBusy}
                />
              </div>
            </div>

            {apps.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-8 px-4 text-center text-xs sm:text-sm text-[var(--text-secondary)]">
                No saved Android apps yet. Click &ldquo;Create New App&rdquo; or &ldquo;Save App&rdquo; above to get started.
              </div>
            ) : (
              <div className="grid gap-3">
                {apps.map((a) => (
                  <div
                    key={a.id}
                    className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
                      editingId === a.id
                        ? 'border-[#eab308]/65 bg-[#241633]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => loadAppIntoForm(a)}
                      className="text-left min-w-0 flex-1 cursor-pointer space-y-0.5"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[var(--text-primary)] truncate">{a.appName}</span>
                        <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-mono text-[var(--text-secondary)]">
                          v{a.versionName}
                        </span>
                      </div>
                      <div className="font-mono text-xs text-[var(--text-muted)] truncate">{a.packageName}</div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void downloadAndroidStarterZip(a)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#eab308]/45 bg-[#2a1545] px-3 py-1.5 text-xs font-medium text-[#fde047] hover:bg-[#3a1d5e] cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        ZIP
                      </button>

                      <DeleteAction
                        confirming={confirmAppId === a.id}
                        onOpen={() => setConfirmAppId(a.id)}
                        onAccept={() => void handleDeleteApp(a)}
                        onCancel={() => setConfirmAppId(null)}
                        prompt="Delete?"
                        busy={deletingBusy}
                        className="px-3 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: APP CONFIGURATION */}
      {activeTab === 'config' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">App Configuration</h2>
            <DeleteAction
              confirming={confirmTabDelete === 'config'}
              onOpen={() => setConfirmTabDelete('config')}
              onAccept={() => {
                startNewApp();
                setConfirmTabDelete(null);
              }}
              onCancel={() => setConfirmTabDelete(null)}
              prompt="Clear config?"
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel>App Name *</FieldLabel>
              <input className={inputCls} value={appName} onChange={(e) => setAppName(e.target.value)} placeholder="Deccan Royal Menswear" />
            </div>
            <div>
              <FieldLabel>Package Name (Application ID) *</FieldLabel>
              <input className={`${inputCls} font-mono`} value={packageName} onChange={(e) => setPackageName(e.target.value)} placeholder="com.lakshmi.store" />
            </div>
            <div>
              <FieldLabel>Version Name</FieldLabel>
              <input className={inputCls} value={versionName} onChange={(e) => setVersionName(e.target.value)} />
            </div>
            <div>
              <FieldLabel>Version Code</FieldLabel>
              <input type="number" min={1} className={inputCls} value={versionCode} onChange={(e) => setVersionCode(e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <FieldLabel>Target HTTPS Website URL *</FieldLabel>
              <input className={inputCls} value={startUrl} onChange={(e) => setStartUrl(e.target.value)} placeholder="https://yourdomain.com" />
            </div>
          </div>
          <GoldButton disabled={saving} onClick={() => void handleSave(false)}>
            <Save className="w-4 h-4" />
            Save Configuration
          </GoldButton>
        </div>
      )}

      {/* TAB 3: ICON DESIGNER */}
      {activeTab === 'icon' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">Icon Designer</h2>
            <DeleteAction
              confirming={confirmTabDelete === 'icon'}
              onOpen={() => setConfirmTabDelete('icon')}
              onAccept={() => {
                setPrimaryColor('#eab308');
                updateMeta({ iconBg: '#140d23' });
                setConfirmTabDelete(null);
              }}
              onCancel={() => setConfirmTabDelete(null)}
              prompt="Reset icon?"
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel>Accent / Badge Color</FieldLabel>
              <input type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="w-full h-11 rounded-lg bg-transparent cursor-pointer" />
            </div>
            <div>
              <FieldLabel>Icon Container Background</FieldLabel>
              <input type="color" value={meta.iconBg} onChange={(e) => updateMeta({ iconBg: e.target.value })} className="w-full h-11 rounded-lg bg-transparent cursor-pointer" />
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-5 pt-2">
            {[
              { label: 'xxxhdpi (192px)', size: 'w-24 h-24 text-2xl' },
              { label: 'xxhdpi (144px)', size: 'w-16 h-16 text-lg' },
              { label: 'xhdpi (96px)', size: 'w-12 h-12 text-sm' },
              { label: 'mdpi (48px)', size: 'w-9 h-9 text-xs' },
            ].map((d) => (
              <div key={d.label} className="text-center space-y-1.5">
                <div
                  className={`${d.size} mx-auto rounded-2xl border border-white/10 flex items-center justify-center font-display font-bold shadow-lg`}
                  style={{ backgroundColor: meta.iconBg, color: primaryColor }}
                >
                  {initials}
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">{d.label}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: SPLASH DESIGNER */}
      {activeTab === 'splash' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">Splash Screen Designer</h2>
            <DeleteAction
              confirming={confirmTabDelete === 'splash'}
              onOpen={() => setConfirmTabDelete('splash')}
              onAccept={() => {
                setSplashText('Welcome');
                updateMeta({ splashBg: '#0c0716' });
                setConfirmTabDelete(null);
              }}
              onCancel={() => setConfirmTabDelete(null)}
              prompt="Reset splash?"
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel>Splash Greeting Text</FieldLabel>
              <input className={inputCls} value={splashText} onChange={(e) => setSplashText(e.target.value)} />
            </div>
            <div>
              <FieldLabel>Splash Background Color</FieldLabel>
              <input type="color" value={meta.splashBg} onChange={(e) => updateMeta({ splashBg: e.target.value })} className="w-full h-11 rounded-lg bg-transparent cursor-pointer" />
            </div>
          </div>
          <div
            className="rounded-2xl border border-[#3d2c60] p-10 flex flex-col items-center justify-center gap-3 text-center"
            style={{ backgroundColor: meta.splashBg }}
          >
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center text-xl font-display font-bold" style={{ backgroundColor: primaryColor, color: '#0a0612' }}>
              {initials}
            </div>
            <div className="text-lg font-semibold text-white">{appName || 'App Name'}</div>
            <div className="text-xs text-[#b4a8cb]">{splashText || 'Welcome'}</div>
          </div>
        </div>
      )}

      {/* TAB 5: APP PREVIEW */}
      {activeTab === 'preview' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 flex flex-col items-center gap-4">
          <div className="w-full flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">Live Phone Shell Preview</h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPreviewMode('splash')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${previewMode === 'splash' ? 'bg-[#facc15] text-[#1a0f2e]' : 'bg-[var(--bg-canvas)] text-[var(--text-secondary)]'}`}
              >
                Splash
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode('app')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${previewMode === 'app' ? 'bg-[#facc15] text-[#1a0f2e]' : 'bg-[var(--bg-canvas)] text-[var(--text-secondary)]'}`}
              >
                App Shell
              </button>
            </div>
          </div>

          <div className="w-[260px] h-[460px] rounded-[30px] border-4 border-[#3d2c60] flex flex-col overflow-hidden shadow-2xl" style={{ backgroundColor: meta.splashBg }}>
            <div className="h-6 bg-[#140d23] flex items-center justify-center">
              <div className="w-14 h-1.5 rounded-full bg-[#3d2c60]" />
            </div>
            {previewMode === 'splash' ? (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-3">
                <div className="w-20 h-20 rounded-2xl flex items-center justify-center text-2xl font-display font-bold" style={{ backgroundColor: primaryColor, color: '#0a0612' }}>
                  {initials}
                </div>
                <div className="text-base font-semibold text-white">{appName || 'App Name'}</div>
                <div className="text-xs text-[#b4a8cb]">{splashText || 'Welcome'}</div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col bg-[#0e081a]">
                <div className="px-4 py-3 flex items-center gap-2.5 border-b border-[#2b1e46] bg-[#140d23]">
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold" style={{ backgroundColor: primaryColor, color: '#0a0612' }}>
                    {initials}
                  </div>
                  <span className="text-xs font-semibold text-white truncate">{appName || 'App Name'}</span>
                </div>
                <div className="flex-1 p-5 flex flex-col items-center justify-center text-center gap-3">
                  <Smartphone className="w-8 h-8 text-[#b4a8cb]" />
                  <div className="text-xs text-[#b4a8cb] break-all">{startUrl || 'https://example.com'}</div>
                  <div className="text-[11px] font-mono text-[#84779e]">v{versionName} ({versionCode})</div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: BUILD APK */}
      {activeTab === 'apk' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">Build &amp; Verify Debug APK</h2>
            <DeleteAction
              confirming={confirmTabDelete === 'apk'}
              onOpen={() => setConfirmTabDelete('apk')}
              onAccept={() => {
                updateMeta({ debugApk: null });
                setConfirmTabDelete(null);
              }}
              onCancel={() => setConfirmTabDelete(null)}
              prompt="Remove APK record?"
            />
          </div>
          <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-4 space-y-2 text-xs">
            <div className="text-[var(--text-secondary)]">Run inside your extracted Kotlin Android Studio project folder:</div>
            <div className="flex items-center gap-2">
              <code className="flex-1 rounded bg-black/50 px-3 py-2 font-mono text-[#fde047]">./gradlew assembleDebug</code>
              <button type="button" onClick={() => copyCommand('./gradlew assembleDebug')} className="p-2 rounded border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[#fde047] cursor-pointer">
                {copiedCmd === './gradlew assembleDebug' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <label className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#eab308]/40 bg-[var(--bg-canvas)] px-6 py-8 text-center cursor-pointer hover:border-[#eab308]/75">
            {inspecting ? <Loader2 className="w-7 h-7 animate-spin text-[#fde047]" /> : <Upload className="w-7 h-7 text-[#fde047]" />}
            <span className="text-sm font-medium text-[var(--text-primary)]">Select local .apk file to compute SHA-256</span>
            <input type="file" accept=".apk" className="sr-only" onChange={(e) => void handleInspectBinary('apk', e.target.files?.[0])} />
          </label>
          {meta.debugApk && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/25 p-4 text-xs space-y-1">
              <div className="font-semibold text-emerald-300">{meta.debugApk.name}</div>
              <div className="text-[var(--text-secondary)]">{(meta.debugApk.sizeBytes / (1024 * 1024)).toFixed(2)} MB · {meta.debugApk.verifiedAt}</div>
              <div className="font-mono text-[#fde047] break-all">SHA-256: {meta.debugApk.sha256}</div>
            </div>
          )}
        </div>
      )}

      {/* TAB 7: BUILD AAB & SIGNING */}
      {activeTab === 'aab' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">Build Signed AAB &amp; Upload Keystore</h2>
            <DeleteAction
              confirming={confirmTabDelete === 'aab'}
              onOpen={() => setConfirmTabDelete('aab')}
              onAccept={() => {
                updateMeta({ signedAab: null });
                setConfirmTabDelete(null);
              }}
              onCancel={() => setConfirmTabDelete(null)}
              prompt="Remove AAB record?"
            />
          </div>
          <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-4 space-y-2 text-xs">
            <div className="text-[var(--text-secondary)]">Generate your Google Play release bundle locally in Android Studio or terminal:</div>
            <div className="flex items-center gap-2">
              <code className="flex-1 rounded bg-black/50 px-3 py-2 font-mono text-[#fde047]">./gradlew bundleRelease</code>
              <button type="button" onClick={() => copyCommand('./gradlew bundleRelease')} className="p-2 rounded border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[#fde047] cursor-pointer">
                {copiedCmd === './gradlew bundleRelease' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <label className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#eab308]/40 bg-[var(--bg-canvas)] px-6 py-8 text-center cursor-pointer hover:border-[#eab308]/75">
            {inspecting ? <Loader2 className="w-7 h-7 animate-spin text-[#fde047]" /> : <Upload className="w-7 h-7 text-[#fde047]" />}
            <span className="text-sm font-medium text-[var(--text-primary)]">Select local signed .aab file to record SHA-256</span>
            <input type="file" accept=".aab" className="sr-only" onChange={(e) => void handleInspectBinary('aab', e.target.files?.[0])} />
          </label>
          {meta.signedAab && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/25 p-4 text-xs space-y-1">
              <div className="font-semibold text-emerald-300">{meta.signedAab.name}</div>
              <div className="text-[var(--text-secondary)]">{(meta.signedAab.sizeBytes / (1024 * 1024)).toFixed(2)} MB · {meta.signedAab.verifiedAt}</div>
              <div className="font-mono text-[#fde047] break-all">SHA-256: {meta.signedAab.sha256}</div>
            </div>
          )}
        </div>
      )}

      {/* TAB 8: TESTING CENTER */}
      {activeTab === 'testing' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div>
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                Android QA Testing Center ({qaStats.passed}/{QA_ITEMS_14.length})
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Record real device test results below. Only mark items Accepted after verifying on a real Android phone or emulator.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {qaStats.attention > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const next: Record<number, QaState> = { ...meta.qaChecks };
                    QA_ITEMS_14.forEach((_, idx) => {
                      if (next[idx] === 'attention') next[idx] = 'untested';
                    });
                    updateMeta({ qaChecks: next });
                    setNotice({ type: 'info', message: 'Cleared all flagged attention items back to untested.' });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/45 bg-amber-950/35 px-3 py-2 text-xs font-medium text-amber-200 hover:bg-amber-900/50 cursor-pointer"
                >
                  Clear Issues ({qaStats.attention})
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const allPass: Record<number, QaState> = {};
                  QA_ITEMS_14.forEach((_, idx) => {
                    allPass[idx] = 'pass';
                  });
                  updateMeta({ qaChecks: allPass });
                  setNotice({ type: 'success', message: 'Marked all 14 Android QA checks as Accepted / Pass.' });
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                Accept All Pass
              </button>
              <DeleteAction
                confirming={confirmTabDelete === 'testing'}
                onOpen={() => setConfirmTabDelete('testing')}
                onAccept={() => {
                  updateMeta({ qaChecks: {} });
                  setConfirmTabDelete(null);
                }}
                onCancel={() => setConfirmTabDelete(null)}
                prompt="Reset QA tests?"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 px-3.5 py-2.5">
              <div className="text-emerald-300 font-semibold tabular-nums">{qaStats.passed}</div>
              <div className="text-[var(--text-muted)]">Accepted / Pass</div>
            </div>
            <div className="rounded-xl border border-amber-500/35 bg-amber-950/20 px-3.5 py-2.5">
              <div className="text-amber-300 font-semibold tabular-nums">{qaStats.attention}</div>
              <div className="text-[var(--text-muted)]">Needs Attention</div>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5">
              <div className="text-[var(--text-primary)] font-semibold tabular-nums">
                {Math.max(0, QA_ITEMS_14.length - qaStats.passed - qaStats.attention)}
              </div>
              <div className="text-[var(--text-muted)]">Untested</div>
            </div>
          </div>

          <div className="space-y-2">
            {QA_ITEMS_14.map((item, idx) => {
              const state = meta.qaChecks[idx] || 'untested';
              return (
                <div
                  key={item}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs transition-colors ${
                    state === 'pass'
                      ? 'border-emerald-500/35 bg-emerald-950/15'
                      : state === 'attention'
                      ? 'border-amber-500/40 bg-amber-950/15'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]'
                  }`}
                >
                  <span className="text-[var(--text-primary)]">{item}</span>
                  <div className="inline-flex items-center gap-1.5 shrink-0">
                    {(['pass', 'attention', 'untested'] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => updateMeta({ qaChecks: { ...meta.qaChecks, [idx]: s } })}
                        className={`rounded-md border px-2.5 py-1 font-medium cursor-pointer transition-colors ${
                          state === s
                            ? s === 'pass'
                              ? 'border-emerald-500/60 bg-emerald-600 text-white font-semibold'
                              : s === 'attention'
                              ? 'border-amber-500/60 bg-amber-950/60 text-amber-200 font-semibold'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                            : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-white'
                        }`}
                      >
                        {s === 'pass' ? (state === 'pass' ? 'Accepted ✓' : 'Accept') : s === 'attention' ? 'Issue' : 'Untested'}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 9: BUILD HISTORY */}
      {activeTab === 'history' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">Verified Binary History ({meta.history.length})</h2>
            <DeleteAction
              confirming={confirmTabDelete === 'history'}
              onOpen={() => setConfirmTabDelete('history')}
              onAccept={() => {
                updateMeta({ history: [] });
                setConfirmTabDelete(null);
              }}
              onCancel={() => setConfirmTabDelete(null)}
              prompt="Clear history?"
            />
          </div>
          {meta.history.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)] text-center py-8">
              No local APK or AAB binaries recorded yet. Inspect a file inside Build APK or Build AAB &amp; Signing.
            </p>
          ) : (
            <div className="space-y-2.5">
              {meta.history.map((h) => (
                <div key={h.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--text-primary)]">{h.name}</span>
                    <span className="uppercase font-mono text-[#fde047]">{h.type}</span>
                  </div>
                  <div className="text-[var(--text-secondary)]">{h.appName} · {(h.sizeBytes / (1024 * 1024)).toFixed(2)} MB · {h.verifiedAt}</div>
                  <div className="font-mono text-[11px] text-[var(--text-muted)] break-all">SHA-256: {h.sha256}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 10: DOWNLOAD CENTER */}
      {activeTab === 'downloads' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div>
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">Kotlin Android Studio Download Center</h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Exports genuine Kotlin, Gradle, and hardened AndroidManifest.xml source files.
              </p>
            </div>
            <DeleteAction
              confirming={confirmTabDelete === 'downloads'}
              onOpen={() => setConfirmTabDelete('downloads')}
              onAccept={() => {
                updateMeta({ stepsDone: meta.stepsDone.filter((i) => i !== 3) });
                setConfirmTabDelete(null);
              }}
              onCancel={() => setConfirmTabDelete(null)}
              prompt="Reset download step?"
            />
          </div>
          <GoldButton disabled={saving} onClick={() => void handleSave(true)} className="px-5 py-3 text-sm font-semibold">
            <Download className="w-4 h-4" />
            Download Kotlin Android Studio ZIP
          </GoldButton>
        </div>
      )}

      {/* TAB 11: RELEASE PREP */}
      {activeTab === 'release' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">Release Preparation</h2>
            <DeleteAction
              confirming={confirmTabDelete === 'release'}
              onOpen={() => setConfirmTabDelete('release')}
              onAccept={() => {
                updateMeta({ stepsDone: [], qaChecks: {}, debugApk: null, signedAab: null });
                setConfirmTabDelete(null);
              }}
              onCancel={() => setConfirmTabDelete(null)}
              prompt="Reset release prep?"
            />
          </div>
          <div className="grid sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
              <div className="text-[var(--text-secondary)]">Config Valid</div>
              <div className={`font-semibold mt-1 ${configValid ? 'text-emerald-400' : 'text-amber-300'}`}>
                {configValid ? 'Ready' : 'Needs HTTPS URL / ID'}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
              <div className="text-[var(--text-secondary)]">Signed AAB Recorded</div>
              <div className={`font-semibold mt-1 ${meta.signedAab ? 'text-emerald-400' : 'text-[#fde047]'}`}>
                {meta.signedAab ? 'Recorded' : 'Pending'}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
              <div className="text-[var(--text-secondary)]">QA Passed</div>
              <div className="font-semibold text-[var(--text-primary)] mt-1 tabular-nums">
                {qaStats.passed} / {QA_ITEMS_14.length}
              </div>
            </div>
          </div>
          <GoldButton onClick={() => onNavigate('play-store')}>
            Continue to Play Store Assistant
            <ArrowRight className="w-4 h-4" />
          </GoldButton>
        </div>
      )}
    </div>
  );
}
