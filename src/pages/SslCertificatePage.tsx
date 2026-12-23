import { useState, useMemo } from 'react';
import {
  Server,
  Save,
  Trash2,
  ShieldCheck,
  Plus,
  Wrench,
  Search,
  RefreshCw,
  Bell,
  FileText,
  Settings,
  Lock,
  Loader2,
  ShieldAlert,
  Download,
  Mail,
} from 'lucide-react';
import { GoldButton, FieldLabel, NoticeBanner, inputCls } from '../components/ui';
import { createSslCheck, toggleSslAutoRenew, deleteOwnedDoc } from '../lib/firestoreService';
import { downloadTextFile } from '../lib/zipExport';
import { formatTimestamp } from '../lib/firebase';
import type { SslCheck, NavId } from '../types';

type SslTab =
  | 'dashboard'
  | 'add'
  | 'install'
  | 'checker'
  | 'renewal'
  | 'notifications'
  | 'reports'
  | 'settings';

type SslStateId =
  | 'not_installed'
  | 'dns_pending'
  | 'verification_pending'
  | 'installation_pending'
  | 'ssl_active'
  | 'renewal_required'
  | 'expiring_soon'
  | 'expired'
  | 'ssl_error';

const SSL_STATES: { id: SslStateId; label: string; dot: string; cls: string }[] = [
  { id: 'not_installed', label: 'Not Installed', dot: 'bg-slate-400', cls: 'border-slate-500/45 bg-slate-900/60 text-slate-200' },
  { id: 'dns_pending', label: 'DNS Pending', dot: 'bg-amber-400', cls: 'border-amber-500/45 bg-amber-950/45 text-amber-200' },
  { id: 'verification_pending', label: 'Verification Pending', dot: 'bg-sky-400', cls: 'border-sky-500/45 bg-sky-950/45 text-sky-200' },
  { id: 'installation_pending', label: 'Installation Pending', dot: 'bg-indigo-400', cls: 'border-indigo-500/45 bg-indigo-950/45 text-indigo-200' },
  { id: 'ssl_active', label: 'SSL Active', dot: 'bg-emerald-400', cls: 'border-emerald-500/45 bg-emerald-950/45 text-emerald-200' },
  { id: 'renewal_required', label: 'Renewal Required', dot: 'bg-orange-400', cls: 'border-orange-500/45 bg-orange-950/45 text-orange-200' },
  { id: 'expiring_soon', label: 'Expiring Soon', dot: 'bg-yellow-400', cls: 'border-yellow-500/45 bg-yellow-950/40 text-yellow-200' },
  { id: 'expired', label: 'Expired', dot: 'bg-rose-400', cls: 'border-rose-500/45 bg-rose-950/45 text-rose-200' },
  { id: 'ssl_error', label: 'SSL Error', dot: 'bg-red-500', cls: 'border-red-500/45 bg-red-950/45 text-red-200' },
];

const TABS: { id: SslTab; label: string; icon: typeof ShieldCheck }[] = [
  { id: 'dashboard', label: 'SSL Dashboard', icon: ShieldCheck },
  { id: 'add', label: '+ Add Domain', icon: Plus },
  { id: 'install', label: 'Install SSL', icon: Wrench },
  { id: 'checker', label: 'HTTPS Checker', icon: Search },
  { id: 'renewal', label: 'Auto Renewal', icon: RefreshCw },
  { id: 'notifications', label: 'SSL Notifications', icon: Bell },
  { id: 'reports', label: 'Certificate Reports', icon: FileText },
  { id: 'settings', label: 'SSL Settings', icon: Settings },
];

const INSTALL_STEPS_9 = [
  'Point your domain A / CNAME DNS records to your hosting provider',
  'Wait for DNS propagation (verify with the live DNS check)',
  'Confirm domain ownership in Netlify / Vercel / Cloudflare / Hostinger',
  'Provision free Let’s Encrypt or platform TLS certificate',
  'Wait until certificate status reads Valid Trusted Certificate',
  'Enable Force HTTPS / HTTP-to-HTTPS redirect in host settings',
  'Update all website links & images to https:// (fix mixed content)',
  'Verify padlock icon on mobile and desktop browsers',
  'Enable auto-renewal reminder tracking below',
];

const SETTINGS_KEY = 'lakshmi_ssl_automation_settings_v1';

interface SslPrefs {
  notifyEmail: string;
  expiryThresholdDays: number;
  defaultHost: string;
  installStepsDone: number[];
}

function defaultPrefs(email: string): SslPrefs {
  return {
    notifyEmail: email,
    expiryThresholdDays: 30,
    defaultHost: 'Cloudflare / Netlify',
    installStepsDone: [],
  };
}

function loadPrefs(email: string): SslPrefs {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaultPrefs(email);
    return { ...defaultPrefs(email), ...(JSON.parse(raw) as Partial<SslPrefs>) };
  } catch {
    return defaultPrefs(email);
  }
}

function savePrefs(prefs: SslPrefs) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

function deriveSslState(check: SslCheck, thresholdDays: number): SslStateId {
  if (!check.dnsResolved) return 'dns_pending';
  if (check.valid) {
    const days = Number(check.daysRemaining ?? 0);
    if (days < 0) return 'expired';
    if (days <= 7) return 'renewal_required';
    if (days <= thresholdDays) return 'expiring_soon';
    return 'ssl_active';
  }
  if (check.errorMessage) return 'ssl_error';
  return 'not_installed';
}

function DeleteBtn({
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

export function SslCertificatePage({
  uid,
  sslChecks,
  adminEmail = '',
  onNavigate,
  onReload,
}: {
  uid: string;
  sslChecks: SslCheck[];
  adminEmail?: string;
  onNavigate: (id: NavId) => void;
  onReload: () => Promise<void>;
}) {
  const [activeTab, setActiveTab] = useState<SslTab>('dashboard');
  const [stateFilter, setStateFilter] = useState<SslStateId | 'all'>('all');
  const [prefs, setPrefs] = useState<SslPrefs>(() => loadPrefs(adminEmail));

  // Domain checker state
  const [domainInput, setDomainInput] = useState('');
  const [checking, setChecking] = useState(false);
  const [latest, setLatest] = useState<{
    domain: string;
    dnsResolved: boolean;
    dnsAddresses: string[];
    valid: boolean;
    issuer: string | null;
    protocol: string | null;
    validTo: string | null;
    daysRemaining: number | null;
    error: string | null;
    isHttps?: boolean;
    statusCode?: number;
  } | null>(null);

  // Inline confirmation states (no window.alert/confirm)
  const [confirmHeaderDelete, setConfirmHeaderDelete] = useState(false);
  const [confirmIndicatorsDelete, setConfirmIndicatorsDelete] = useState(false);
  const [confirmEmptyDelete, setConfirmEmptyDelete] = useState(false);
  const [confirmAllDelete, setConfirmAllDelete] = useState(false);
  const [confirmRowId, setConfirmRowId] = useState<string | null>(null);
  const [confirmTabDelete, setConfirmTabDelete] = useState<string | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  const updatePrefs = (patch: Partial<SslPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefs(next);
      return next;
    });
  };

  const stats = useMemo(() => {
    let active = 0;
    let expiring = 0;
    let attention = 0;
    for (const s of sslChecks) {
      const st = deriveSslState(s, prefs.expiryThresholdDays);
      if (st === 'ssl_active') active += 1;
      else if (st === 'expiring_soon' || st === 'renewal_required') expiring += 1;
      else attention += 1;
    }
    return { total: sslChecks.length, active, expiring, attention };
  }, [sslChecks, prefs.expiryThresholdDays]);

  const filteredChecks = useMemo(() => {
    if (stateFilter === 'all') return sslChecks;
    return sslChecks.filter((s) => deriveSslState(s, prefs.expiryThresholdDays) === stateFilter);
  }, [sslChecks, stateFilter, prefs.expiryThresholdDays]);

  const handleSaveRecords = async () => {
    savePrefs(prefs);
    await onReload();
    setNotice({
      type: 'success',
      message: 'SSL preferences saved and Firestore verification records refreshed.',
    });
  };

  const handleInspect = async (rawDomain: string, saveToDb = true) => {
    const clean = rawDomain.trim();
    if (!clean) {
      setNotice({ type: 'error', message: 'Enter a domain name such as example.com.' });
      return;
    }
    setDomainInput(clean);
    setChecking(true);
    setNotice(null);
    setLatest(null);
    try {
      const [sslRes, seoRes] = await Promise.all([
        fetch('/api/check-ssl', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ domain: clean }),
        }).then((r) => r.json().then((data) => ({ ok: r.ok, data }))),
        fetch('/api/check-seo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: /^https?:\/\//i.test(clean) ? clean : `https://${clean}` }),
        })
          .then((r) => r.json())
          .catch(() => null),
      ]);

      if (!sslRes.ok || !sslRes.data?.ok) {
        setNotice({ type: 'error', message: sslRes.data?.error || 'Live TLS inspection failed.' });
        return;
      }

      const d = sslRes.data;
      setLatest({
        ...d,
        isHttps: Boolean(seoRes?.isHttps),
        statusCode: typeof seoRes?.statusCode === 'number' ? seoRes.statusCode : undefined,
      });

      if (saveToDb) {
        await createSslCheck(uid, {
          domain: d.domain,
          valid: Boolean(d.valid),
          issuer: d.issuer || '',
          protocol: d.protocol || '',
          validTo: d.validTo || '',
          daysRemaining: d.daysRemaining ?? 0,
          dnsResolved: Boolean(d.dnsResolved),
          autoRenew: true,
          errorMessage: d.error || '',
        });
        await onReload();
        setNotice({ type: 'success', message: `Live TLS check saved for ${d.domain}.` });
      }
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'TLS inspection request failed.' });
    } finally {
      setChecking(false);
    }
  };

  const handleDeleteOne = async (id: string) => {
    setDeletingBusy(true);
    try {
      await deleteOwnedDoc('sslChecks', id);
      await onReload();
      setConfirmRowId(null);
      setNotice({ type: 'success', message: 'SSL verification record deleted.' });
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Failed to delete record.' });
    } finally {
      setDeletingBusy(false);
    }
  };

  const handleDeleteAll = async () => {
    if (sslChecks.length === 0) {
      setDomainInput('');
      setLatest(null);
      setStateFilter('all');
      setConfirmHeaderDelete(false);
      setConfirmEmptyDelete(false);
      setConfirmAllDelete(false);
      setNotice({ type: 'info', message: 'Cleared checker inputs and filters.' });
      return;
    }
    setDeletingBusy(true);
    try {
      await Promise.all(sslChecks.map((s) => deleteOwnedDoc('sslChecks', s.id)));
      await onReload();
      setLatest(null);
      setConfirmHeaderDelete(false);
      setConfirmEmptyDelete(false);
      setConfirmAllDelete(false);
      setNotice({ type: 'success', message: `Deleted ${sslChecks.length} SSL verification record(s).` });
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Failed to delete records.' });
    } finally {
      setDeletingBusy(false);
    }
  };

  const exportCsv = () => {
    const header = 'Domain,Valid,DNS Resolved,Protocol,Issuer,Expires,Days Remaining,Auto Renew\n';
    const rows = sslChecks
      .map(
        (s) =>
          `"${s.domain}",${s.valid},${s.dnsResolved},"${s.protocol || ''}","${s.issuer || ''}","${s.validTo || ''}",${s.daysRemaining ?? ''},${s.autoRenew}`
      )
      .join('\n');
    downloadTextFile(header + rows, 'ssl-certificate-report.csv', 'text/csv;charset=utf-8');
  };

  const renderLatestBox = () =>
    latest && (
      <div
        className={`rounded-xl border p-4 space-y-2.5 text-xs ${
          latest.valid
            ? 'border-emerald-500/50 bg-emerald-950/30'
            : 'border-rose-500/50 bg-rose-950/30'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold">
            {latest.valid ? (
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
            ) : (
              <ShieldAlert className="w-5 h-5 text-rose-400" />
            )}
            <span>
              {latest.domain} — {latest.valid ? 'Valid Trusted Certificate' : 'Certificate Not Valid / Unreachable'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setLatest(null)}
            className="inline-flex items-center gap-1 rounded border border-rose-500/40 bg-rose-950/40 px-2.5 py-1 text-rose-200 hover:bg-rose-900/50 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            Delete
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div>
            <span className="text-[var(--text-muted)] block">Issuer</span>
            <span className="text-[var(--text-primary)] font-medium">{latest.issuer || '—'}</span>
          </div>
          <div>
            <span className="text-[var(--text-muted)] block">Protocol</span>
            <span className="font-mono text-[var(--text-primary)]">{latest.protocol || '—'}</span>
          </div>
          <div>
            <span className="text-[var(--text-muted)] block">Days Remaining</span>
            <span className="tabular-nums text-[var(--text-primary)]">{latest.daysRemaining ?? '—'}</span>
          </div>
          <div>
            <span className="text-[var(--text-muted)] block">DNS IP / HTTP</span>
            <span className="font-mono text-[var(--text-primary)]">
              {latest.dnsAddresses?.join(', ') || 'Unresolved'}
              {latest.statusCode ? ` · HTTP ${latest.statusCode}` : ''}
            </span>
          </div>
        </div>
        {latest.error && <div className="text-rose-200">{latest.error}</div>}
      </div>
    );

  return (
    <div className="space-y-5 max-w-5xl">
      {/* Header matching screenshot */}
      <div className="space-y-3.5">
        <div className="space-y-1.5 max-w-2xl">
          <div className="text-xs font-medium text-[#fde047] tracking-wide">
            Live TLS Inspection · Free Let&apos;s Encrypt &amp; Hosting SSL · HTTPS Security · Auto Renewal
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.12] text-[var(--text-primary)]">
            SSL Certificate Automation System
          </h1>
          <p className="text-sm sm:text-base leading-relaxed text-[var(--text-secondary)]">
            Verify real DNS records, live TLS certificates, HTTP-to-HTTPS redirection, mixed content, and renewal schedules with honest status reporting and automatic customer notifications.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('hosting')}
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] hover:border-[#eab308]/60 hover:text-[#fde047] cursor-pointer"
          >
            <Server className="w-4 h-4" />
            Domain &amp; Hosting
          </button>

          <GoldButton onClick={() => void handleSaveRecords()} className="px-4 py-2.5 text-sm font-semibold">
            <Save className="w-4 h-4" />
            Save SSL Records
          </GoldButton>

          <DeleteBtn
            confirming={confirmHeaderDelete}
            onOpen={() => setConfirmHeaderDelete(true)}
            onAccept={() => void handleDeleteAll()}
            onCancel={() => setConfirmHeaderDelete(false)}
            prompt={sslChecks.length > 0 ? `Delete all ${sslChecks.length}?` : 'Clear checker?'}
            busy={deletingBusy}
            className="py-2.5"
          />
        </div>
      </div>

      {notice && <NoticeBanner type={notice.type} message={notice.message} onClose={() => setNotice(null)} />}

      {/* 8-Tab Grid matching screenshot */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[#0b0714]/90 p-2.5 grid grid-cols-2 sm:grid-cols-4 gap-1.5">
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

      {/* TAB 1: SSL DASHBOARD */}
      {activeTab === 'dashboard' && (
        <div className="space-y-5">
          {/* 4 KPI Cards (2×2 on mobile, 4-col on desktop) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-col justify-between min-h-[100px]">
              <span className="text-xs sm:text-sm text-[var(--text-secondary)]">Tracked Domains</span>
              <span className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tabular-nums mt-2">
                {stats.total}
              </span>
            </div>
            <div className="rounded-2xl border border-emerald-500/25 bg-[var(--bg-surface)] p-4 flex flex-col justify-between min-h-[100px]">
              <span className="text-xs sm:text-sm text-emerald-300">Verified SSL Active</span>
              <span className="font-display text-2xl sm:text-3xl font-bold text-emerald-400 tabular-nums mt-2">
                {stats.active}
              </span>
            </div>
            <div className="rounded-2xl border border-amber-500/25 bg-[var(--bg-surface)] p-4 flex flex-col justify-between min-h-[100px]">
              <span className="text-xs sm:text-sm text-[#fde047]">Expiring / Renewal</span>
              <span className="font-display text-2xl sm:text-3xl font-bold text-[#fde047] tabular-nums mt-2">
                {stats.expiring}
              </span>
            </div>
            <div className="rounded-2xl border border-rose-500/25 bg-[var(--bg-surface)] p-4 flex flex-col justify-between min-h-[100px]">
              <span className="text-xs sm:text-sm text-rose-300">Needs Attention</span>
              <span className="font-display text-2xl sm:text-3xl font-bold text-rose-400 tabular-nums mt-2">
                {stats.attention}
              </span>
            </div>
          </div>

          {/* All 9 Verified States Indicator Card */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[#0f0a19]/90 p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <h2 className="text-sm sm:text-base font-semibold text-[var(--text-primary)]">
                SSL Status Indicators (All 9 Verified States)
              </h2>
              <DeleteBtn
                confirming={confirmIndicatorsDelete}
                onOpen={() => setConfirmIndicatorsDelete(true)}
                onAccept={() => {
                  setStateFilter('all');
                  setConfirmIndicatorsDelete(false);
                  setNotice({ type: 'info', message: 'Status filter cleared.' });
                }}
                onCancel={() => setConfirmIndicatorsDelete(false)}
                prompt="Reset filter?"
                className="px-3 py-1.5 text-xs"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {SSL_STATES.map((st) => {
                const selected = stateFilter === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStateFilter(selected ? 'all' : st.id)}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer transition-all ${st.cls} ${
                      selected ? 'ring-2 ring-[#facc15]' : 'opacity-95 hover:opacity-100'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${st.dot}`} />
                    {st.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Empty State OR Saved SSL Domains List */}
          {sslChecks.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-12 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl border border-[#eab308]/40 bg-[#2a1545]/80 flex items-center justify-center">
                <Lock className="w-7 h-7 text-[#facc15]" />
              </div>
              <div className="space-y-2 max-w-md mx-auto">
                <h2 className="text-xl font-semibold text-[var(--text-primary)] leading-snug">
                  No Domains Connected for SSL Yet
                </h2>
                <p className="text-xs sm:text-sm leading-relaxed text-[var(--text-secondary)]">
                  Add your custom domain or free hosting subdomain to run live TLS certificate checks, 9-step SSL setup, and automatic expiry monitoring.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
                <GoldButton onClick={() => setActiveTab('add')} className="px-5 py-2.5 text-sm font-semibold">
                  <Plus className="w-4 h-4" />
                  Add First Domain
                </GoldButton>
                <button
                  type="button"
                  onClick={() => setActiveTab('checker')}
                  className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] hover:border-[#eab308]/60 hover:text-[#fde047] cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  Quick HTTPS Security Check
                </button>
                <DeleteBtn
                  confirming={confirmEmptyDelete}
                  onOpen={() => setConfirmEmptyDelete(true)}
                  onAccept={() => void handleDeleteAll()}
                  onCancel={() => setConfirmEmptyDelete(false)}
                  prompt="Clear inputs?"
                  className="py-2.5"
                />
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                  Tracked SSL Domains ({filteredChecks.length})
                </h2>
                <DeleteBtn
                  confirming={confirmAllDelete}
                  onOpen={() => setConfirmAllDelete(true)}
                  onAccept={() => void handleDeleteAll()}
                  onCancel={() => setConfirmAllDelete(false)}
                  prompt={`Delete all ${sslChecks.length}?`}
                  label="Delete All"
                  busy={deletingBusy}
                />
              </div>

              {filteredChecks.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)] py-6 text-center">
                  No domains match the selected SSL status filter.
                </p>
              ) : (
                <div className="grid gap-3">
                  {filteredChecks.map((s) => {
                    const stId = deriveSslState(s, prefs.expiryThresholdDays);
                    const stMeta = SSL_STATES.find((x) => x.id === stId) || SSL_STATES[0];
                    return (
                      <div key={s.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 space-y-2.5 text-xs">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-0.5">
                            <div className="text-sm font-semibold text-[var(--text-primary)]">{s.domain}</div>
                            <div className="text-[var(--text-secondary)]">
                              Issuer: {s.issuer || s.errorMessage || '—'} · Protocol: {s.protocol || '—'}
                            </div>
                            <div className="text-[var(--text-muted)]">
                              Days Left: {s.daysRemaining ?? '—'} · Checked: {formatTimestamp(s.createdAt)}
                            </div>
                          </div>
                          <span className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium ${stMeta.cls}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${stMeta.dot}`} />
                            {stMeta.label}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={checking}
                            onClick={() => void handleInspect(s.domain, true)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#eab308]/45 bg-[#2a1545] px-3 py-1.5 text-xs font-medium text-[#fde047] hover:bg-[#3a1d5e] cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            Re-check
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await toggleSslAutoRenew(s.id, !s.autoRenew);
                              await onReload();
                            }}
                            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] hover:border-[#eab308]/50 cursor-pointer"
                          >
                            Auto-Renew Reminder: {s.autoRenew ? 'ON' : 'OFF'}
                          </button>
                          <DeleteBtn
                            confirming={confirmRowId === s.id}
                            onOpen={() => setConfirmRowId(s.id)}
                            onAccept={() => void handleDeleteOne(s.id)}
                            onCancel={() => setConfirmRowId(null)}
                            prompt="Delete?"
                            busy={deletingBusy}
                            className="px-3 py-1.5 text-xs"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ADD DOMAIN */}
      {activeTab === 'add' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div>
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">Add Domain &amp; Run Live TLS Verification</h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Inspects real DNS &amp; TLS certificate state and saves the result to Firestore.
              </p>
            </div>
            <DeleteBtn
              confirming={confirmTabDelete === 'add'}
              onOpen={() => setConfirmTabDelete('add')}
              onAccept={() => {
                setDomainInput('');
                setLatest(null);
                setConfirmTabDelete(null);
              }}
              onCancel={() => setConfirmTabDelete(null)}
              prompt="Clear input?"
            />
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              className={inputCls}
              value={domainInput}
              onChange={(e) => setDomainInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleInspect(domainInput, true);
              }}
              placeholder="yourdomain.com or my-site.netlify.app"
            />
            <GoldButton disabled={checking} onClick={() => void handleInspect(domainInput, true)} className="shrink-0">
              {checking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              {checking ? 'Checking...' : 'Check & Add Domain'}
            </GoldButton>
          </div>
          {renderLatestBox()}
        </div>
      )}

      {/* TAB 3: INSTALL SSL */}
      {activeTab === 'install' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div>
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                9-Step Free SSL Setup Checklist ({prefs.installStepsDone.length}/9)
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Actual TLS issuance and HTTPS redirect toggles are configured on your hosting provider.
              </p>
            </div>
            <DeleteBtn
              confirming={confirmTabDelete === 'install'}
              onOpen={() => setConfirmTabDelete('install')}
              onAccept={() => {
                updatePrefs({ installStepsDone: [] });
                setConfirmTabDelete(null);
              }}
              onCancel={() => setConfirmTabDelete(null)}
              prompt="Reset steps?"
            />
          </div>
          <div className="space-y-2">
            {INSTALL_STEPS_9.map((step, idx) => {
              const done = prefs.installStepsDone.includes(idx);
              return (
                <label key={step} className="flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={done}
                    onChange={() =>
                      updatePrefs({
                        installStepsDone: done
                          ? prefs.installStepsDone.filter((i) => i !== idx)
                          : [...prefs.installStepsDone, idx],
                      })
                    }
                    className="mt-0.5 accent-[#facc15] w-4 h-4 shrink-0"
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

      {/* TAB 4: HTTPS CHECKER */}
      {activeTab === 'checker' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">Quick HTTPS &amp; TLS Security Checker</h2>
            <DeleteBtn
              confirming={confirmTabDelete === 'checker'}
              onOpen={() => setConfirmTabDelete('checker')}
              onAccept={() => {
                setDomainInput('');
                setLatest(null);
                setConfirmTabDelete(null);
              }}
              onCancel={() => setConfirmTabDelete(null)}
              prompt="Clear check?"
            />
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              className={inputCls}
              value={domainInput}
              onChange={(e) => setDomainInput(e.target.value)}
              placeholder="example.com"
            />
            <GoldButton disabled={checking} onClick={() => void handleInspect(domainInput, false)} className="shrink-0">
              {checking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              Run Quick Check
            </GoldButton>
          </div>
          {renderLatestBox()}
        </div>
      )}

      {/* TAB 5: AUTO RENEWAL */}
      {activeTab === 'renewal' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div>
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">Auto-Renewal Reminder Schedule</h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Track reminder toggles for each domain. Actual SSL renewal runs automatically on your host (Let&apos;s Encrypt / Cloudflare).
              </p>
            </div>
            <DeleteBtn
              confirming={confirmTabDelete === 'renewal'}
              onOpen={() => setConfirmTabDelete('renewal')}
              onAccept={() => void handleDeleteAll()}
              onCancel={() => setConfirmTabDelete(null)}
              prompt={sslChecks.length > 0 ? 'Delete all domains?' : 'Clear?'}
              busy={deletingBusy}
            />
          </div>
          {sslChecks.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)] text-center py-6">No tracked domains yet.</p>
          ) : (
            <div className="space-y-2.5">
              {sslChecks.map((s) => (
                <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3 text-xs">
                  <div>
                    <div className="font-semibold text-[var(--text-primary)]">{s.domain}</div>
                    <div className="text-[var(--text-muted)]">Days Remaining: {s.daysRemaining ?? '—'}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await toggleSslAutoRenew(s.id, !s.autoRenew);
                        await onReload();
                      }}
                      className={`rounded-lg border px-3 py-1.5 font-medium cursor-pointer ${
                        s.autoRenew
                          ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                          : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {s.autoRenew ? 'Reminder ON' : 'Reminder OFF'}
                    </button>
                    <DeleteBtn
                      confirming={confirmRowId === s.id}
                      onOpen={() => setConfirmRowId(s.id)}
                      onAccept={() => void handleDeleteOne(s.id)}
                      onCancel={() => setConfirmRowId(null)}
                      prompt="Delete?"
                      className="px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 6: SSL NOTIFICATIONS */}
      {activeTab === 'notifications' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">SSL Expiry Notification Settings</h2>
            <DeleteBtn
              confirming={confirmTabDelete === 'notifications'}
              onOpen={() => setConfirmTabDelete('notifications')}
              onAccept={() => {
                updatePrefs({ notifyEmail: '', expiryThresholdDays: 30 });
                setConfirmTabDelete(null);
              }}
              onCancel={() => setConfirmTabDelete(null)}
              prompt="Reset alerts?"
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel>Alert Recipient Email</FieldLabel>
              <input type="email" className={inputCls} value={prefs.notifyEmail} onChange={(e) => updatePrefs({ notifyEmail: e.target.value })} placeholder={adminEmail || 'owner@domain.com'} />
            </div>
            <div>
              <FieldLabel>Warn Before Expiry (Days)</FieldLabel>
              <select className={inputCls} value={prefs.expiryThresholdDays} onChange={(e) => updatePrefs({ expiryThresholdDays: Number(e.target.value) })}>
                <option value={7}>7 Days Before Expiry</option>
                <option value={14}>14 Days Before Expiry</option>
                <option value={30}>30 Days Before Expiry</option>
                <option value={60}>60 Days Before Expiry</option>
              </select>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('emails')}
            className="inline-flex items-center gap-2 rounded-lg border border-[#eab308]/50 bg-[#2a1545] px-4 py-2 text-xs font-medium text-[#fde047] hover:bg-[#3a1d5e] cursor-pointer"
          >
            <Mail className="w-4 h-4" />
            Configure Email Provider in Customer Email Dashboard
          </button>
        </div>
      )}

      {/* TAB 7: CERTIFICATE REPORTS */}
      {activeTab === 'reports' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">SSL Certificate Reports ({sslChecks.length})</h2>
            <DeleteBtn
              confirming={confirmTabDelete === 'reports'}
              onOpen={() => setConfirmTabDelete('reports')}
              onAccept={() => void handleDeleteAll()}
              onCancel={() => setConfirmTabDelete(null)}
              prompt={sslChecks.length > 0 ? 'Delete all reports?' : 'Clear?'}
              busy={deletingBusy}
            />
          </div>
          <GoldButton disabled={sslChecks.length === 0} onClick={exportCsv}>
            <Download className="w-4 h-4" />
            Export Report CSV
          </GoldButton>
          {sslChecks.length === 0 && (
            <p className="text-xs text-[var(--text-secondary)]">Run a TLS verification first to generate report rows.</p>
          )}
        </div>
      )}

      {/* TAB 8: SSL SETTINGS */}
      {activeTab === 'settings' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">SSL Automation Settings</h2>
            <DeleteBtn
              confirming={confirmTabDelete === 'settings'}
              onOpen={() => setConfirmTabDelete('settings')}
              onAccept={() => {
                const fresh = defaultPrefs(adminEmail);
                setPrefs(fresh);
                savePrefs(fresh);
                setConfirmTabDelete(null);
                setNotice({ type: 'info', message: 'SSL settings reset to defaults.' });
              }}
              onCancel={() => setConfirmTabDelete(null)}
              prompt="Reset settings?"
            />
          </div>
          <div className="max-w-sm">
            <FieldLabel>Preferred Free SSL Provider</FieldLabel>
            <select className={inputCls} value={prefs.defaultHost} onChange={(e) => updatePrefs({ defaultHost: e.target.value })}>
              <option>Cloudflare / Netlify</option>
              <option>Vercel Automatic HTTPS</option>
              <option>Hostinger Free SSL</option>
              <option>Let&apos;s Encrypt (Certbot)</option>
            </select>
          </div>
        </div>
      )}
    </div>
  );
}
