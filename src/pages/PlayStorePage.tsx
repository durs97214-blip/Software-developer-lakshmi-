import { useState, useEffect, useMemo } from 'react';
import {
  Smartphone,
  Save,
  Trash2,
  LayoutGrid,
  FileCode2,
  UserCheck,
  ShieldCheck,
  Image as ImageIcon,
  FlaskConical,
  GitBranch,
  Package,
  Rocket,
  FileText,
  CheckCircle2,
  ArrowRight,
  Upload,
  ExternalLink,
  Download,
  Copy,
  Check,
  AlertTriangle,
  Store,
} from 'lucide-react';
import { GoldButton, FieldLabel, NoticeBanner, inputCls } from '../components/ui';
import { updateAndroidApp, deleteOwnedDoc } from '../lib/firestoreService';
import type { AndroidAppConfig, NavId } from '../types';

type PlayTab =
  | 'dashboard'
  | 'import'
  | 'account'
  | 'policy'
  | 'listing'
  | 'testing'
  | 'tracks'
  | 'releases'
  | 'console'
  | 'reports';

type CheckState = 'pending' | 'pass' | 'flag';
type TestState = 'untested' | 'pass' | 'fail';
type ConsoleStage = 'draft' | 'testing' | 'review' | 'published' | 'rejected';

interface ImportedBundle {
  name: string;
  sizeBytes: number;
  ext: string;
  sha256: string;
  importedAt: string;
}

interface PlayProgress {
  bundle: ImportedBundle | null;
  accountName: string;
  developerId: string;
  accountEmail: string;
  accountType: 'personal' | 'organization';
  privacyUrl: string;
  policyChecks: Record<number, CheckState>;
  testChecks: Record<number, TestState>;
  checklist13: number[];
  track: 'internal' | 'closed' | 'open' | 'production';
  testerCount: string;
  releaseNotes: string;
  consoleStage: ConsoleStage;
  listingReviewed: boolean;
  manualConsoleAccepted?: boolean;
}

const STORAGE_PREFIX = 'lakshmi_play_assistant_v1_';

const TABS: { id: PlayTab; label: string; icon: typeof LayoutGrid }[] = [
  { id: 'dashboard', label: 'Play Dashboard', icon: LayoutGrid },
  { id: 'import', label: 'Import AAB / APK', icon: FileCode2 },
  { id: 'account', label: 'Developer Account', icon: UserCheck },
  { id: 'policy', label: 'Policy Checker', icon: ShieldCheck },
  { id: 'listing', label: 'Store Listing', icon: ImageIcon },
  { id: 'testing', label: 'Testing Center', icon: FlaskConical },
  { id: 'tracks', label: 'Testing Tracks', icon: GitBranch },
  { id: 'releases', label: 'Release Manager', icon: Package },
  { id: 'console', label: 'Console & Publish', icon: Rocket },
  { id: 'reports', label: 'Play Reports', icon: FileText },
];

const POLICY_ITEMS_15 = [
  'Target API Level 35+ (Android 15) configured',
  'HTTPS enforced (usesCleartextTraffic=false)',
  'Public HTTPS Privacy Policy URL added',
  'Data Safety disclosure form prepared',
  'Content rating questionnaire completed',
  'No restricted permissions (SMS/Call Log/All Files)',
  'App icon 512×512 PNG meets Play guidelines',
  'Feature graphic 1024×500 PNG prepared',
  'Screenshots accurately reflect live app UI',
  'No misleading brand names or trademark misuse',
  'Account deletion link provided (if accounts exist)',
  'Third-party SDK privacy policies reviewed',
  'Signed release AAB built with upload keystore',
  'App Access credentials provided for reviewers (if login required)',
  'Ads & Target Audience declarations completed',
];

const TEST_ITEMS_15 = [
  'App launches cleanly without crash or ANR',
  'Splash screen displays correctly on cold start',
  'All navigation links & bottom bars respond',
  'Back button navigates inside WebView properly',
  'Images & icons load cleanly on mobile data',
  'Forms validate and show clear error states',
  'WhatsApp / tel: / mailto: deep links open',
  'Responsive layout on small phones (360px wide)',
  'Responsive layout on tablets / large screens',
  'Offline fallback banner displays without internet',
  'HTTPS padlock & SSL trust pass on Android',
  'Keyboard does not cover active form inputs',
  'Scrolling performance is smooth at 60fps',
  'No console errors or broken asset requests',
  'Uninstall & clean reinstall works cleanly',
];

const CHECKLIST_13 = [
  'Create app record in Google Play Console',
  'Confirm package name uniqueness',
  'Complete Store Listing title & descriptions',
  'Upload 512×512 icon & 1024×500 feature graphic',
  'Upload 2–8 phone screenshots',
  'Add public Privacy Policy URL',
  'Complete App Access & Ads declarations',
  'Complete Content Rating & Target Audience',
  'Complete Data Safety form',
  'Upload signed release .aab to Internal Testing',
  'Complete required tester window (Closed Testing if personal account)',
  'Review Pre-launch report warnings',
  'Roll out to Production after review approval',
];

function createDefaultProgress(): PlayProgress {
  return {
    bundle: null,
    accountName: '',
    developerId: '',
    accountEmail: '',
    accountType: 'personal',
    privacyUrl: '',
    policyChecks: {},
    testChecks: {},
    checklist13: [],
    track: 'internal',
    testerCount: '0',
    releaseNotes: '',
    consoleStage: 'draft',
    listingReviewed: false,
  };
}

function loadProgress(appId: string): PlayProgress {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + (appId || 'default'));
    if (!raw) return createDefaultProgress();
    const parsed = JSON.parse(raw) as Partial<PlayProgress>;
    return { ...createDefaultProgress(), ...parsed };
  } catch {
    return createDefaultProgress();
  }
}

function saveProgressToStorage(appId: string, progress: PlayProgress) {
  try {
    localStorage.setItem(STORAGE_PREFIX + (appId || 'default'), JSON.stringify(progress));
  } catch {
    // ignore storage errors
  }
}

async function computeSha256(file: File): Promise<string> {
  try {
    const buffer = await file.arrayBuffer();
    const hash = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(hash))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return 'unavailable';
  }
}

function InlineDeleteButton({
  confirming,
  onOpenConfirm,
  onAccept,
  onCancel,
  promptText = 'Delete?',
  label = 'Delete',
  busy = false,
  className = '',
}: {
  confirming: boolean;
  onOpenConfirm: () => void;
  onAccept: () => void;
  onCancel: () => void;
  promptText?: string;
  label?: string;
  busy?: boolean;
  className?: string;
}) {
  if (confirming) {
    return (
      <div className={`inline-flex items-center gap-2 rounded-lg border border-rose-500/50 bg-rose-950/60 px-3 py-2 text-xs shrink-0 ${className}`}>
        <span className="text-rose-200">{promptText}</span>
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
      onClick={onOpenConfirm}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/45 bg-rose-950/40 px-4 py-2 text-xs sm:text-sm font-medium text-rose-300 hover:bg-rose-900/50 cursor-pointer transition-colors shrink-0 ${className}`}
    >
      <Trash2 className="w-4 h-4" />
      {label}
    </button>
  );
}

export function PlayStorePage({
  apps,
  onNavigate,
  onReload,
}: {
  apps: AndroidAppConfig[];
  onNavigate: (id: NavId) => void;
  onReload: () => Promise<void>;
}) {
  const [activeTab, setActiveTab] = useState<PlayTab>('dashboard');
  const [selectedId, setSelectedId] = useState<string>(apps[0]?.id || '');

  useEffect(() => {
    if (!selectedId && apps.length > 0) {
      setSelectedId(apps[0].id);
    }
  }, [apps, selectedId]);

  const selected = apps.find((a) => a.id === selectedId) || null;
  const activeKey = selected?.id || 'default';

  const [progress, setProgress] = useState<PlayProgress>(() => loadProgress(activeKey));
  const [shortDesc, setShortDesc] = useState(selected?.shortDesc || '');
  const [fullDesc, setFullDesc] = useState(selected?.fullDesc || '');
  const [copiedReport, setCopiedReport] = useState(false);
  const [importing, setImporting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingBusy, setDeletingBusy] = useState(false);

  // Inline confirmation states (no window.alert/confirm)
  const [confirmHeaderDelete, setConfirmHeaderDelete] = useState(false);
  const [confirmWorkflowDelete, setConfirmWorkflowDelete] = useState(false);
  const [confirmActiveAppDelete, setConfirmActiveAppDelete] = useState(false);
  const [confirmBundleDelete, setConfirmBundleDelete] = useState(false);
  const [confirmTabDelete, setConfirmTabDelete] = useState<string | null>(null);

  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  useEffect(() => {
    const next = loadProgress(activeKey);
    setProgress(next);
    setShortDesc(selected?.shortDesc || '');
    setFullDesc(selected?.fullDesc || '');
  }, [activeKey, selected?.shortDesc, selected?.fullDesc]);

  const updateProgress = (patch: Partial<PlayProgress>) => {
    setProgress((prev) => {
      const next = { ...prev, ...patch };
      saveProgressToStorage(activeKey, next);
      return next;
    });
  };

  const metrics = useMemo(() => {
    const policyPass = POLICY_ITEMS_15.filter((_, i) => progress.policyChecks[i] === 'pass').length;
    const policyFlag = POLICY_ITEMS_15.filter((_, i) => progress.policyChecks[i] === 'flag').length;
    const testPass = TEST_ITEMS_15.filter((_, i) => progress.testChecks[i] === 'pass').length;
    const testFail = TEST_ITEMS_15.filter((_, i) => progress.testChecks[i] === 'fail').length;
    const testUntested = TEST_ITEMS_15.length - testPass - testFail;
    const checklistDone = progress.checklist13.length;

    const allStages = apps.map((a) => loadProgress(a.id));
    const readyCount = allStages.filter(
      (p) =>
        Boolean(p.bundle?.ext === '.aab') &&
        POLICY_ITEMS_15.filter((_, i) => p.policyChecks[i] === 'pass').length === POLICY_ITEMS_15.length &&
        p.consoleStage === 'draft'
    ).length;
    const testingCount = allStages.filter((p) => p.consoleStage === 'testing').length;
    const reviewCount = allStages.filter((p) => p.consoleStage === 'review').length;
    const publishedCount = allStages.filter((p) => p.consoleStage === 'published').length;
    const rejectedCount = allStages.filter((p) => p.consoleStage === 'rejected').length;
    const policyIssues = allStages.reduce(
      (sum, p) => sum + POLICY_ITEMS_15.filter((_, i) => p.policyChecks[i] === 'flag').length,
      0
    );
    const requiredActions =
      (selected ? 0 : 1) +
      (progress.bundle ? 0 : 1) +
      (policyFlag > 0 ? policyFlag : 0) +
      (testFail > 0 ? testFail : 0);

    return {
      policyPass,
      policyFlag,
      testPass,
      testFail,
      testUntested,
      checklistDone,
      readyCount,
      testingCount,
      reviewCount,
      publishedCount,
      rejectedCount,
      policyIssues,
      requiredActions: Math.max(apps.length === 0 ? 1 : 0, requiredActions),
    };
  }, [apps, progress, selected]);

  const handleSaveAll = async () => {
    setSaving(true);
    setNotice(null);
    try {
      saveProgressToStorage(activeKey, progress);
      if (selected) {
        await updateAndroidApp(selected.id, {
          shortDesc: shortDesc.trim(),
          fullDesc: fullDesc.trim(),
          status:
            progress.consoleStage === 'review' || progress.consoleStage === 'published'
              ? 'awaiting_play_console'
              : selected.status,
        });
        await onReload();
      }
      setNotice({
        type: 'success',
        message: selected
          ? `Publishing progress and store listing saved for ${selected.appName}.`
          : 'Publishing checklist progress saved locally.',
      });
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Failed to save progress.' });
    } finally {
      setSaving(false);
    }
  };

  const handleBundleUpload = async (file: File | undefined) => {
    if (!file) return;
    const lower = file.name.toLowerCase();
    const ext = lower.endsWith('.aab') ? '.aab' : lower.endsWith('.apk') ? '.apk' : '';
    if (!ext) {
      setNotice({ type: 'error', message: 'Please select a valid .aab or .apk Android package file.' });
      return;
    }
    setImporting(true);
    setNotice(null);
    try {
      const sha256 = await computeSha256(file);
      updateProgress({
        bundle: {
          name: file.name,
          sizeBytes: file.size,
          ext,
          sha256,
          importedAt: new Date().toLocaleString(),
        },
      });
      setNotice({
        type: 'success',
        message: `Inspected ${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB). Note: upload keystore signatures must still be verified by Google Play Console.`,
      });
    } finally {
      setImporting(false);
    }
  };

  const handleResetProgress = () => {
    const fresh = createDefaultProgress();
    setProgress(fresh);
    saveProgressToStorage(activeKey, fresh);
    setConfirmHeaderDelete(false);
    setConfirmWorkflowDelete(false);
    setConfirmTabDelete(null);
    setNotice({ type: 'info', message: 'Publishing progress reset for this project.' });
  };

  const handleDeleteActiveApp = async () => {
    if (!selected) {
      handleResetProgress();
      setConfirmActiveAppDelete(false);
      return;
    }
    setDeletingBusy(true);
    try {
      await deleteOwnedDoc('androidApps', selected.id);
      try {
        localStorage.removeItem(STORAGE_PREFIX + selected.id);
      } catch {
        // ignore
      }
      await onReload();
      setSelectedId('');
      setConfirmActiveAppDelete(false);
      setNotice({ type: 'success', message: `Deleted Android app "${selected.appName}".` });
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Failed to delete app.' });
    } finally {
      setDeletingBusy(false);
    }
  };

  const buildReportText = () => {
    return [
      '=== Google Play Store Readiness Report ===',
      `App: ${selected?.appName || 'No app selected'}`,
      `Package: ${selected?.packageName || '—'}`,
      `Version: ${selected ? `v${selected.versionName} (${selected.versionCode})` : '—'}`,
      `Bundle: ${progress.bundle ? `${progress.bundle.name} (${(progress.bundle.sizeBytes / (1024 * 1024)).toFixed(2)} MB, SHA-256: ${progress.bundle.sha256.slice(0, 16)}...)` : 'Not imported'}`,
      `Policy Readiness: ${metrics.policyPass}/${POLICY_ITEMS_15.length} Passed · ${metrics.policyFlag} Flagged`,
      `Testing Results: ${metrics.testPass}/${TEST_ITEMS_15.length} Passed · ${metrics.testFail} Failed · ${metrics.testUntested} Untested`,
      `13-Step Checklist: ${metrics.checklistDone}/${CHECKLIST_13.length} Done`,
      `Target Track: ${progress.track}`,
      `Manual Play Console Stage: ${progress.consoleStage}`,
      `Developer Account: ${progress.accountName || '—'} (${progress.accountType})`,
      `Privacy Policy URL: ${progress.privacyUrl || '—'}`,
      '',
      'Note: Live Play Store approval and analytics are only available inside Google Play Console.',
    ].join('\n');
  };

  const workflowSteps: { label: string; done: boolean; tab: PlayTab }[] = [
    { label: 'Create App', done: Boolean(selected), tab: 'dashboard' },
    { label: 'Build', done: Boolean(selected), tab: 'dashboard' },
    { label: 'Test', done: metrics.testPass === TEST_ITEMS_15.length, tab: 'testing' },
    { label: 'Sign', done: Boolean(progress.bundle?.ext === '.aab'), tab: 'import' },
    { label: 'Generate AAB', done: Boolean(progress.bundle?.ext === '.aab'), tab: 'import' },
    { label: 'Import AAB', done: Boolean(progress.bundle), tab: 'import' },
    { label: 'Policy Check', done: metrics.policyPass === POLICY_ITEMS_15.length && metrics.policyFlag === 0, tab: 'policy' },
    { label: 'Store Listing', done: Boolean(shortDesc.trim() && fullDesc.trim()), tab: 'listing' },
    { label: 'Testing Track', done: progress.consoleStage === 'testing' || progress.consoleStage === 'review' || progress.consoleStage === 'published', tab: 'tracks' },
    { label: 'Review', done: progress.consoleStage === 'review' || progress.consoleStage === 'published', tab: 'console' },
    { label: 'Publish', done: progress.consoleStage === 'published', tab: 'console' },
  ];

  return (
    <div className="space-y-5 max-w-5xl">
      {/* Header matching screenshot */}
      <div className="space-y-3.5">
        <div className="space-y-1.5 max-w-2xl">
          <div className="text-xs font-medium text-[#fde047] tracking-wide">
            Signed AAB Validation · Policy Readiness · Testing Tracks · Play Console Publishing System
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.12] text-[var(--text-primary)]">
            Google Play Store Publishing Assistant
          </h1>
          <p className="text-sm sm:text-base leading-relaxed text-[var(--text-secondary)]">
            Import your signed Android App Bundle (.aab) from Android App Builder, verify Play policy readiness, test across tracks, manage releases, and track genuine Google Play Console status.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('android')}
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] hover:border-[#eab308]/60 hover:text-[#fde047] cursor-pointer transition-colors"
          >
            <Smartphone className="w-4 h-4" />
            Android App Builder
          </button>

          <GoldButton onClick={() => void handleSaveAll()} disabled={saving} className="px-4 py-2.5 text-sm font-semibold">
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Publishing Progress'}
          </GoldButton>

          <InlineDeleteButton
            confirming={confirmHeaderDelete}
            onOpenConfirm={() => setConfirmHeaderDelete(true)}
            onAccept={handleResetProgress}
            onCancel={() => setConfirmHeaderDelete(false)}
            promptText="Reset progress?"
            className="py-2.5"
          />
        </div>
      </div>

      {notice && <NoticeBanner type={notice.type} message={notice.message} onClose={() => setNotice(null)} />}

      {/* 10-Tab Grid matching screenshot */}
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

      {/* TAB 1: PLAY DASHBOARD */}
      {activeTab === 'dashboard' && (
        <div className="space-y-5">
          {/* 8 KPI Cards (2×4 on mobile, 4×2 on desktop) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: 'Total Apps', value: apps.length, color: 'text-[var(--text-primary)]' },
              { label: 'Ready for Publishing', value: metrics.readyCount, color: 'text-indigo-400' },
              { label: 'Testing in Progress', value: metrics.testingCount, color: 'text-sky-400' },
              { label: 'Policy Issues', value: metrics.policyIssues, color: 'text-amber-400' },
              { label: 'Submitted for Review', value: metrics.reviewCount, color: 'text-violet-400' },
              { label: 'Published Apps', value: metrics.publishedCount, color: 'text-emerald-400' },
              { label: 'Rejected Apps', value: metrics.rejectedCount, color: 'text-rose-400' },
              { label: 'Required Actions', value: metrics.requiredActions, color: 'text-[#fde047]' },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-col justify-between min-h-[104px]"
              >
                <span className="text-xs sm:text-sm text-[var(--text-secondary)] leading-snug">{kpi.label}</span>
                <span className={`font-display text-2xl sm:text-3xl font-bold tabular-nums mt-3 ${kpi.color}`}>
                  {kpi.value}
                </span>
              </div>
            ))}
          </div>

          {/* End-to-End Workflow Card */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-2">
                <h2 className="text-lg sm:text-xl font-semibold text-[var(--text-primary)] leading-snug">
                  End-to-End Android App Builder → Play Store Workflow
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs text-[var(--text-secondary)] capitalize">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--text-muted)]" />
                  {progress.consoleStage}
                </span>
              </div>

              <InlineDeleteButton
                confirming={confirmWorkflowDelete}
                onOpenConfirm={() => setConfirmWorkflowDelete(true)}
                onAccept={handleResetProgress}
                onCancel={() => setConfirmWorkflowDelete(false)}
                promptText="Reset workflow?"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {workflowSteps.map((step, idx) => (
                <div key={step.label} className="inline-flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab(step.tab)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                      step.done
                        ? 'border-emerald-500/45 bg-emerald-950/40 text-emerald-300'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[#eab308]/50 hover:text-[#fde047]'
                    }`}
                  >
                    {step.done && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                    {step.label}
                  </button>
                  {idx < workflowSteps.length - 1 && (
                    <ArrowRight className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Active Android App Project Card matching screenshot */}
          <div className="rounded-2xl border border-[#eab308]/35 bg-gradient-to-br from-[#231438] via-[#170f26] to-[#120b1e] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-[#fde047]">Active Android App Project</div>
                <h2 className="text-2xl font-semibold text-[var(--text-primary)]">
                  {selected ? selected.appName : 'No Android app created yet'}
                </h2>
                <p className="font-mono text-xs text-[var(--text-secondary)]">
                  {selected
                    ? `(${selected.packageName}) · v${selected.versionName} (${selected.versionCode})`
                    : 'Create your first app in Android App Builder to manage its Play Store launch.'}
                </p>
              </div>

              {apps.length > 1 && (
                <select
                  className={`${inputCls} max-w-[260px]`}
                  value={selectedId}
                  onChange={(e) => setSelectedId(e.target.value)}
                >
                  {apps.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.appName}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <GoldButton onClick={() => setActiveTab('import')} className="px-4 py-2.5 text-sm font-semibold">
                Import Signed AAB
              </GoldButton>
              <button
                type="button"
                onClick={() => setActiveTab('policy')}
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] hover:border-[#eab308]/60 hover:text-[#fde047] cursor-pointer"
              >
                Run Policy Check
              </button>
              <InlineDeleteButton
                confirming={confirmActiveAppDelete}
                onOpenConfirm={() => setConfirmActiveAppDelete(true)}
                onAccept={() => void handleDeleteActiveApp()}
                onCancel={() => setConfirmActiveAppDelete(false)}
                promptText={selected ? `Delete "${selected.appName}"?` : 'Reset draft?'}
                busy={deletingBusy}
                className="py-2.5"
              />
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[#0f0a19]/80 p-3.5 space-y-1">
                <div className="text-xs text-[var(--text-secondary)]">Signed AAB Status</div>
                <div className={`text-sm font-semibold ${progress.bundle?.ext === '.aab' ? 'text-emerald-300' : 'text-[#fde047]'}`}>
                  {progress.bundle
                    ? `${progress.bundle.name} (${progress.bundle.ext.toUpperCase()})`
                    : 'Not imported / invalid'}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[#0f0a19]/80 p-3.5 space-y-1">
                <div className="text-xs text-[var(--text-secondary)]">Policy Readiness</div>
                <div className="text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                  {metrics.policyPass}/{POLICY_ITEMS_15.length} Passed · {metrics.policyFlag} Flagged
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[#0f0a19]/80 p-3.5 space-y-1">
                <div className="text-xs text-[var(--text-secondary)]">App Testing Results</div>
                <div className="text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                  {metrics.testPass}/{TEST_ITEMS_15.length} Passed · {metrics.testUntested} Untested
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[#0f0a19]/80 p-3.5 space-y-1">
                <div className="text-xs text-[var(--text-secondary)]">13-Step Checklist</div>
                <div className="text-sm font-semibold text-[#fde047] tabular-nums">
                  {metrics.checklistDone} / {CHECKLIST_13.length} Done
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: IMPORT AAB / APK */}
      {activeTab === 'import' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div>
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">Import Signed AAB / APK</h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Inspect your local Android App Bundle file size and SHA-256 checksum before uploading to Google Play Console.
              </p>
            </div>
            <InlineDeleteButton
              confirming={confirmBundleDelete}
              onOpenConfirm={() => setConfirmBundleDelete(true)}
              onAccept={() => {
                updateProgress({ bundle: null });
                setConfirmBundleDelete(false);
                setNotice({ type: 'info', message: 'Imported bundle record cleared.' });
              }}
              onCancel={() => setConfirmBundleDelete(false)}
              promptText="Remove bundle?"
            />
          </div>

          <label className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#eab308]/40 bg-[var(--bg-canvas)] px-6 py-10 text-center cursor-pointer hover:border-[#eab308]/75 transition-colors">
            <Upload className="w-8 h-8 text-[#fde047]" />
            <span className="text-sm font-medium text-[var(--text-primary)]">
              {importing ? 'Reading file checksum...' : 'Select a .aab or .apk file from your device'}
            </span>
            <span className="text-xs text-[var(--text-muted)]">
              File stays local in your browser and is never uploaded to external servers.
            </span>
            <input
              type="file"
              accept=".aab,.apk"
              className="sr-only"
              onChange={(e) => void handleBundleUpload(e.target.files?.[0])}
            />
          </label>

          {progress.bundle && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/25 p-4 space-y-1.5 text-xs">
              <div className="text-sm font-semibold text-emerald-300">{progress.bundle.name}</div>
              <div className="text-[var(--text-secondary)]">
                Size: {(progress.bundle.sizeBytes / (1024 * 1024)).toFixed(2)} MB · Type: {progress.bundle.ext.toUpperCase()} · Imported: {progress.bundle.importedAt}
              </div>
              <div className="font-mono text-[11px] text-[#fde047] break-all">
                SHA-256: {progress.bundle.sha256}
              </div>
            </div>
          )}

          <div className="rounded-xl border border-amber-500/35 bg-amber-950/20 p-3.5 text-xs text-amber-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Browsers cannot cryptographically verify Android upload keystore signatures. Verify your bundle signature inside Android Studio or after uploading to Google Play Console.
            </span>
          </div>
        </div>
      )}

      {/* TAB 3: DEVELOPER ACCOUNT */}
      {activeTab === 'account' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">Google Play Developer Account Notes</h2>
            <InlineDeleteButton
              confirming={confirmTabDelete === 'account'}
              onOpenConfirm={() => setConfirmTabDelete('account')}
              onAccept={() => {
                updateProgress({ accountName: '', developerId: '', accountEmail: '', accountType: 'personal', privacyUrl: '' });
                setConfirmTabDelete(null);
              }}
              onCancel={() => setConfirmTabDelete(null)}
              promptText="Clear account?"
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel>Developer Display Name</FieldLabel>
              <input className={inputCls} value={progress.accountName} onChange={(e) => updateProgress({ accountName: e.target.value })} placeholder="Software Developer Lakshmi" />
            </div>
            <div>
              <FieldLabel>Developer Account ID</FieldLabel>
              <input className={inputCls} value={progress.developerId} onChange={(e) => updateProgress({ developerId: e.target.value })} placeholder="Optional Console ID" />
            </div>
            <div>
              <FieldLabel>Support Email</FieldLabel>
              <input type="email" className={inputCls} value={progress.accountEmail} onChange={(e) => updateProgress({ accountEmail: e.target.value })} placeholder="support@yourdomain.com" />
            </div>
            <div>
              <FieldLabel>Account Type</FieldLabel>
              <select className={inputCls} value={progress.accountType} onChange={(e) => updateProgress({ accountType: e.target.value as 'personal' | 'organization' })}>
                <option value="personal">Personal Account (Closed Testing Required)</option>
                <option value="organization">Organization Account</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <FieldLabel>Public Privacy Policy URL (HTTPS)</FieldLabel>
              <input type="url" className={inputCls} value={progress.privacyUrl} onChange={(e) => updateProgress({ privacyUrl: e.target.value })} placeholder="https://yourdomain.com/privacy-policy" />
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: POLICY CHECKER */}
      {activeTab === 'policy' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div>
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                Play Policy Checker ({metrics.policyPass}/{POLICY_ITEMS_15.length} Passed · {metrics.policyFlag} Flagged)
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">Tap any status button to mark each Play policy requirement honestly.</p>
            </div>
            <InlineDeleteButton
              confirming={confirmTabDelete === 'policy'}
              onOpenConfirm={() => setConfirmTabDelete('policy')}
              onAccept={() => {
                updateProgress({ policyChecks: {} });
                setConfirmTabDelete(null);
              }}
              onCancel={() => setConfirmTabDelete(null)}
              promptText="Reset policy checks?"
            />
          </div>
          <div className="space-y-2">
            {POLICY_ITEMS_15.map((item, idx) => {
              const state = progress.policyChecks[idx] || 'pending';
              return (
                <div key={item} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs">
                  <span className="text-[var(--text-primary)]">{item}</span>
                  <div className="inline-flex items-center gap-1.5 shrink-0">
                    {(['pass', 'flag', 'pending'] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => updateProgress({ policyChecks: { ...progress.policyChecks, [idx]: s } })}
                        className={`rounded-md border px-2.5 py-1 capitalize font-medium cursor-pointer ${
                          state === s
                            ? s === 'pass'
                              ? 'border-emerald-500/50 bg-emerald-950/50 text-emerald-300'
                              : s === 'flag'
                              ? 'border-rose-500/50 bg-rose-950/50 text-rose-300'
                              : 'border-[#eab308]/50 bg-[#2a1545] text-[#fde047]'
                            : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-white'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 5: STORE LISTING */}
      {activeTab === 'listing' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">Store Listing Draft</h2>
            <InlineDeleteButton
              confirming={confirmTabDelete === 'listing'}
              onOpenConfirm={() => setConfirmTabDelete('listing')}
              onAccept={() => {
                setShortDesc('');
                setFullDesc('');
                setConfirmTabDelete(null);
              }}
              onCancel={() => setConfirmTabDelete(null)}
              promptText="Clear listing?"
            />
          </div>
          <div>
            <FieldLabel>Short Description ({shortDesc.length}/80)</FieldLabel>
            <input className={inputCls} maxLength={80} value={shortDesc} onChange={(e) => setShortDesc(e.target.value)} placeholder="Fast mobile experience for your customers" />
          </div>
          <div>
            <FieldLabel>Full Description ({fullDesc.length}/1500)</FieldLabel>
            <textarea rows={5} className={inputCls} maxLength={1500} value={fullDesc} onChange={(e) => setFullDesc(e.target.value)} placeholder="Describe features, services, and contact details..." />
          </div>
          <GoldButton onClick={() => void handleSaveAll()} disabled={saving}>
            <Save className="w-4 h-4" />
            Save Store Listing
          </GoldButton>
        </div>
      )}

      {/* TAB 6: TESTING CENTER */}
      {activeTab === 'testing' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">
              App Testing Center ({metrics.testPass}/{TEST_ITEMS_15.length} Passed · {metrics.testFail} Failed)
            </h2>
            <InlineDeleteButton
              confirming={confirmTabDelete === 'testing'}
              onOpenConfirm={() => setConfirmTabDelete('testing')}
              onAccept={() => {
                updateProgress({ testChecks: {} });
                setConfirmTabDelete(null);
              }}
              onCancel={() => setConfirmTabDelete(null)}
              promptText="Reset tests?"
            />
          </div>
          <div className="space-y-2">
            {TEST_ITEMS_15.map((item, idx) => {
              const state = progress.testChecks[idx] || 'untested';
              return (
                <div key={item} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs">
                  <span className="text-[var(--text-primary)]">{item}</span>
                  <div className="inline-flex items-center gap-1.5 shrink-0">
                    {(['pass', 'fail', 'untested'] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => updateProgress({ testChecks: { ...progress.testChecks, [idx]: s } })}
                        className={`rounded-md border px-2.5 py-1 capitalize font-medium cursor-pointer ${
                          state === s
                            ? s === 'pass'
                              ? 'border-emerald-500/50 bg-emerald-950/50 text-emerald-300'
                              : s === 'fail'
                              ? 'border-rose-500/50 bg-rose-950/50 text-rose-300'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                            : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-white'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 7: TESTING TRACKS */}
      {activeTab === 'tracks' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">Testing Tracks Planner</h2>
            <InlineDeleteButton
              confirming={confirmTabDelete === 'tracks'}
              onOpenConfirm={() => setConfirmTabDelete('tracks')}
              onAccept={() => {
                updateProgress({ track: 'internal', testerCount: '0' });
                setConfirmTabDelete(null);
              }}
              onCancel={() => setConfirmTabDelete(null)}
              promptText="Reset track?"
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            {(
              [
                { id: 'internal', name: 'Internal Testing', desc: 'Fastest rollout to up to 100 internal testers.' },
                { id: 'closed', name: 'Closed Testing (Alpha)', desc: 'Required 12+ opted-in testers for 14 days on new personal accounts.' },
                { id: 'open', name: 'Open Testing (Beta)', desc: 'Publicly discoverable beta before final release.' },
                { id: 'production', name: 'Production Rollout', desc: 'Full Google Play Store release after review approval.' },
              ] as const
            ).map((tr) => (
              <button
                key={tr.id}
                type="button"
                onClick={() => updateProgress({ track: tr.id })}
                className={`rounded-xl border p-4 text-left space-y-1 cursor-pointer transition-colors ${
                  progress.track === tr.id
                    ? 'border-[#eab308]/65 bg-[#2a1545]/80 text-[#fde047]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-white'
                }`}
              >
                <div className="text-sm font-semibold">{tr.name}</div>
                <div className="text-xs opacity-80">{tr.desc}</div>
              </button>
            ))}
          </div>
          <div className="max-w-xs">
            <FieldLabel>Planned Tester Count</FieldLabel>
            <input type="number" min="0" className={inputCls} value={progress.testerCount} onChange={(e) => updateProgress({ testerCount: e.target.value })} />
          </div>
        </div>
      )}

      {/* TAB 8: RELEASE MANAGER */}
      {activeTab === 'releases' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">
              Release Manager &amp; 13-Step Checklist ({metrics.checklistDone}/{CHECKLIST_13.length})
            </h2>
            <InlineDeleteButton
              confirming={confirmTabDelete === 'releases'}
              onOpenConfirm={() => setConfirmTabDelete('releases')}
              onAccept={() => {
                updateProgress({ checklist13: [], releaseNotes: '' });
                setConfirmTabDelete(null);
              }}
              onCancel={() => setConfirmTabDelete(null)}
              promptText="Clear release?"
            />
          </div>
          <div>
            <FieldLabel>Release Notes (What&apos;s New)</FieldLabel>
            <textarea rows={3} className={inputCls} value={progress.releaseNotes} onChange={(e) => updateProgress({ releaseNotes: e.target.value })} placeholder="Initial release with mobile-responsive browsing and instant contact options." />
          </div>
          <div className="space-y-2">
            {CHECKLIST_13.map((step, idx) => {
              const done = progress.checklist13.includes(idx);
              return (
                <label key={step} className="flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={done}
                    onChange={() =>
                      updateProgress({
                        checklist13: done
                          ? progress.checklist13.filter((i) => i !== idx)
                          : [...progress.checklist13, idx],
                      })
                    }
                    className="mt-0.5 accent-[#eab308] w-4 h-4 shrink-0"
                  />
                  <span className={done ? 'text-emerald-300' : 'text-[var(--text-primary)]'}>
                    {idx + 1}. {step}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 9: CONSOLE & PUBLISH */}
      {activeTab === 'console' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">Google Play Console Status (Manual Tracker)</h2>
            <InlineDeleteButton
              confirming={confirmTabDelete === 'console'}
              onOpenConfirm={() => setConfirmTabDelete('console')}
              onAccept={() => {
                updateProgress({ consoleStage: 'draft', manualConsoleAccepted: false });
                setConfirmTabDelete(null);
                setNotice({ type: 'info', message: 'Reset Play Console manual stage to Draft.' });
              }}
              onCancel={() => setConfirmTabDelete(null)}
              promptText="Reset status?"
            />
          </div>

          {progress.manualConsoleAccepted ? (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/25 p-4 space-y-2.5 text-xs text-emerald-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 font-semibold text-emerald-300 text-sm">
                  <Check className="w-4 h-4 shrink-0" />
                  Manual Play Console Mode Accepted
                </div>
                <button
                  type="button"
                  onClick={() => updateProgress({ manualConsoleAccepted: false })}
                  className="text-xs text-[var(--text-secondary)] hover:text-white underline cursor-pointer"
                >
                  Reset
                </button>
              </div>
              <p className="leading-relaxed text-emerald-100/85">
                Current owner-confirmed stage:{' '}
                <strong className="capitalize text-[#fde047]">{progress.consoleStage}</strong>. Update the stage below only after completing each step inside Google Play Console.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-amber-500/35 bg-amber-950/20 p-4 space-y-3 text-xs text-amber-200">
              <div className="flex items-start gap-2">
                <Store className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="leading-relaxed">
                  Google Play Console API is not connected to this browser workspace. Update the stage below manually only after completing each step inside Google Play Console.
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    updateProgress({ manualConsoleAccepted: true });
                    setNotice({
                      type: 'success',
                      message: 'Accepted Manual Google Play Console Mode. Select your real stage below after completing steps in Play Console.',
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer transition-colors"
                >
                  <Check className="w-3.5 h-3.5" />
                  Accept Manual Console Mode
                </button>
              </div>
            </div>
          )}

          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2">
            {(['draft', 'testing', 'review', 'published', 'rejected'] as ConsoleStage[]).map((stage) => {
              const active = progress.consoleStage === stage;
              return (
                <button
                  key={stage}
                  type="button"
                  onClick={() => {
                    updateProgress({ consoleStage: stage, manualConsoleAccepted: true });
                    setNotice({
                      type: 'success',
                      message: `Manual Play Console stage updated to "${stage}".`,
                    });
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold capitalize cursor-pointer transition-colors ${
                    active
                      ? 'border-[#eab308] bg-[#facc15] text-[#1a0f2e]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-white hover:border-[#eab308]/50'
                  }`}
                >
                  {active && <Check className="w-3.5 h-3.5" />}
                  {stage}
                </button>
              );
            })}
          </div>

          <div className="grid sm:grid-cols-2 gap-2.5 pt-1 text-xs">
            {[
              { step: '01', title: 'Draft', desc: 'Create app in Play Console, add store listing, icon, screenshots, and privacy policy URL.' },
              { step: '02', title: 'Testing', desc: 'Upload signed AAB to Internal or Closed Testing and verify on real Android devices.' },
              { step: '03', title: 'Review', desc: 'Complete Data Safety & Content Rating forms, then submit your release for Google review.' },
              { step: '04', title: 'Published', desc: 'Mark Published only after Play Console shows your app is live on Google Play.' },
            ].map((item) => (
              <div key={item.step} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 space-y-1">
                <div className="font-semibold text-[#fde047]">{item.step}. {item.title}</div>
                <p className="text-[var(--text-secondary)] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>

          <a
            href="https://play.google.com/console"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg border border-[#eab308]/50 bg-[#2a1545] px-4 py-2.5 text-sm font-medium text-[#fde047] hover:bg-[#3a1d5e]"
          >
            Open Google Play Console <ExternalLink className="w-4 h-4" />
          </a>
        </div>
      )}

      {/* TAB 10: PLAY REPORTS */}
      {activeTab === 'reports' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div>
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">Readiness Summary Report</h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Export your honest local readiness summary before submitting to Google Play Console.
              </p>
            </div>
            <InlineDeleteButton
              confirming={confirmTabDelete === 'reports'}
              onOpenConfirm={() => setConfirmTabDelete('reports')}
              onAccept={handleResetProgress}
              onCancel={() => setConfirmTabDelete(null)}
              promptText="Reset report?"
            />
          </div>
          <pre className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 text-xs text-[var(--text-secondary)] font-mono whitespace-pre-wrap overflow-x-auto leading-relaxed">
            {buildReportText()}
          </pre>
          <div className="flex flex-wrap gap-2.5">
            <GoldButton
              onClick={() => {
                navigator.clipboard?.writeText(buildReportText());
                setCopiedReport(true);
                setTimeout(() => setCopiedReport(false), 1800);
              }}
            >
              {copiedReport ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copiedReport ? 'Copied!' : 'Copy Report'}
            </GoldButton>
            <button
              type="button"
              onClick={() => {
                const blob = new Blob([buildReportText()], { type: 'text/plain' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `${(selected?.appName || 'play-store').toLowerCase().replace(/\s+/g, '-')}-readiness-report.txt`;
                a.click();
                URL.revokeObjectURL(url);
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:border-[#eab308]/60 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Download TXT
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
