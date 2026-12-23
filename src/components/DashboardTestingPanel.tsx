import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Play,
  Loader2,
  Trash2,
  Check,
  Plus,
  ShieldCheck,
  Globe,
  RotateCcw,
} from 'lucide-react';
import { Panel, GoldButton, SubtleButton, NoticeBanner, inputCls } from './ui';
import { auth, getGmailConnection } from '../lib/firebase';
import type { Project, ServerHealth } from '../types';

type TestStatus = 'yes' | 'no' | 'pending';

interface LiveTestItem {
  id: string;
  label: string;
  detail: string;
  status: TestStatus;
  kind: 'system' | 'url';
}

interface ManualTestItem {
  id: string;
  label: string;
  status: 'yes' | 'no';
}

const MANUAL_TESTS_KEY = 'sdl_dashboard_qa_tests_v1';

const DEFAULT_MANUAL_TESTS: ManualTestItem[] = [
  { id: 'm-desktop', label: 'Desktop View Checked', status: 'yes' },
  { id: 'm-mobile', label: 'Mobile Phone View Checked', status: 'no' },
  { id: 'm-zip', label: 'Download HTML / ZIP Tested', status: 'no' },
  { id: 'm-contact', label: 'WhatsApp & Contact Button Tested', status: 'no' },
];

function loadManualTests(): ManualTestItem[] {
  try {
    const raw = localStorage.getItem(MANUAL_TESTS_KEY);
    if (!raw) return DEFAULT_MANUAL_TESTS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed
        .filter(
          (item): item is ManualTestItem =>
            item &&
            typeof item.id === 'string' &&
            typeof item.label === 'string' &&
            (item.status === 'yes' || item.status === 'no')
        )
        .slice(0, 30);
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_MANUAL_TESTS;
}

function YesNoBadge({ status }: { status: TestStatus }) {
  if (status === 'yes') {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md border border-emerald-500/70 bg-emerald-600/25 text-emerald-200 text-xs font-bold tracking-wide whitespace-nowrap shrink-0">
        <span className="w-2 h-2 rounded-full bg-emerald-400" />
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
        YES
      </span>
    );
  }
  if (status === 'no') {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md border border-rose-500/70 bg-rose-600/25 text-rose-200 text-xs font-bold tracking-wide whitespace-nowrap shrink-0">
        <span className="w-2 h-2 rounded-full bg-rose-400" />
        <XCircle className="w-3.5 h-3.5 text-rose-400" />
        NO
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)] text-xs font-semibold whitespace-nowrap shrink-0">
      NOT RUN
    </span>
  );
}

export function DashboardTestingPanel({
  projects,
  health,
  defaultUrl = '',
}: {
  projects: Project[];
  health?: ServerHealth | null;
  defaultUrl?: string;
}) {
  const [testUrl, setTestUrl] = useState(defaultUrl);
  const [running, setRunning] = useState(false);
  const [lastRunAt, setLastRunAt] = useState<string | null>(null);
  const [systemResults, setSystemResults] = useState<LiveTestItem[]>([]);
  const [urlResults, setUrlResults] = useState<LiveTestItem[]>([]);
  const [manualTests, setManualTests] = useState<ManualTestItem[]>(() => loadManualTests());
  const [newTestLabel, setNewTestLabel] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  useEffect(() => {
    if (!testUrl && defaultUrl) {
      setTestUrl(defaultUrl);
    }
  }, [defaultUrl, testUrl]);

  useEffect(() => {
    try {
      localStorage.setItem(MANUAL_TESTS_KEY, JSON.stringify(manualTests));
    } catch {
      // ignore storage errors
    }
  }, [manualTests]);

  const computeLocalChecks = useCallback(
    (freshHealth: ServerHealth | null | undefined, serverReachable: boolean): LiveTestItem[] => {
      const user = auth.currentUser;
      const emailReady = Boolean(freshHealth?.smtpConfigured || getGmailConnection().accessToken);
      const isHttpsPage =
        typeof window !== 'undefined' &&
        (window.location.protocol === 'https:' || window.location.hostname === 'localhost');

      return [
        {
          id: 'sys-server',
          label: 'Backend Server Running',
          detail: serverReachable ? 'Connected to /api/health' : 'Could not reach /api/health',
          status: serverReachable ? 'yes' : 'no',
          kind: 'system',
        },
        {
          id: 'sys-auth',
          label: 'Verified Google Sign-In',
          detail: user?.emailVerified
            ? `Verified: ${user.email || 'Account'}`
            : 'Email not verified or signed out',
          status: user?.emailVerified ? 'yes' : 'no',
          kind: 'system',
        },
        {
          id: 'sys-gemini',
          label: 'Gemini AI Website Engine',
          detail: freshHealth?.geminiConfigured
            ? 'Ready for website generation & template customization'
            : 'Missing GEMINI_API_KEY in server secrets',
          status: freshHealth?.geminiConfigured ? 'yes' : 'no',
          kind: 'system',
        },
        {
          id: 'sys-https',
          label: 'HTTPS Secure Connection',
          detail: isHttpsPage ? 'Loaded over secure connection' : 'Not using HTTPS',
          status: isHttpsPage ? 'yes' : 'no',
          kind: 'system',
        },
        {
          id: 'sys-projects',
          label: 'Saved Website Project Exists',
          detail:
            projects.length > 0
              ? `${projects.length} website${projects.length === 1 ? '' : 's'} saved in cloud database`
              : 'No saved website project yet',
          status: projects.length > 0 ? 'yes' : 'no',
          kind: 'system',
        },
        {
          id: 'sys-email',
          label: 'Email Delivery Connected',
          detail: freshHealth?.smtpConfigured
            ? 'Server SMTP configured'
            : getGmailConnection().accessToken
            ? 'Gmail OAuth connected in this session'
            : 'Connect Gmail or configure SMTP in Settings',
          status: emailReady ? 'yes' : 'no',
          kind: 'system',
        },
      ];
    },
    [projects.length]
  );

  // Initial automatic honest system evaluation
  useEffect(() => {
    setSystemResults(computeLocalChecks(health, Boolean(health?.ok)));
  }, [computeLocalChecks, health]);

  const handleRunAllTests = async () => {
    setRunning(true);
    setNotice(null);

    let freshHealth: ServerHealth | null = health || null;
    let serverReachable = false;

    try {
      const hRes = await fetch('/api/health', { cache: 'no-store' });
      if (hRes.ok) {
        freshHealth = (await hRes.json()) as ServerHealth;
        serverReachable = Boolean(freshHealth?.ok);
      }
    } catch {
      serverReachable = false;
    }

    const nextSystem = computeLocalChecks(freshHealth, serverReachable);
    setSystemResults(nextSystem);

    const rawUrl = testUrl.trim();
    const nextUrlItems: LiveTestItem[] = [];

    if (rawUrl) {
      const withScheme = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
      let domainOnly = '';
      try {
        domainOnly = new URL(withScheme).hostname;
      } catch {
        domainOnly = '';
      }

      try {
        const seoRes = await fetch('/api/check-seo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: withScheme }),
        });
        const seoData = (await seoRes.json()) as {
          ok?: boolean;
          error?: string;
          statusCode?: number;
          isHttps?: boolean;
          mobileFriendly?: boolean;
          title?: string;
          score?: number;
        };

        if (seoRes.ok && seoData.ok) {
          const isHttpOk = (seoData.statusCode ?? 0) >= 200 && (seoData.statusCode ?? 0) < 400;
          nextUrlItems.push({
            id: 'url-live',
            label: 'Live Website Reachable',
            detail: `HTTP ${seoData.statusCode} · ${seoData.isHttps ? 'HTTPS active' : 'HTTP only'}`,
            status: isHttpOk ? 'yes' : 'no',
            kind: 'url',
          });
          nextUrlItems.push({
            id: 'url-mobile',
            label: 'Mobile Responsive Viewport',
            detail: seoData.mobileFriendly ? 'Viewport meta tag found' : 'Missing mobile viewport tag',
            status: seoData.mobileFriendly ? 'yes' : 'no',
            kind: 'url',
          });
          nextUrlItems.push({
            id: 'url-seo',
            label: 'SEO Score ≥ 60%',
            detail: `Measured score: ${seoData.score ?? 0}%${seoData.title ? ` · "${seoData.title.slice(0, 42)}"` : ''}`,
            status: (seoData.score ?? 0) >= 60 ? 'yes' : 'no',
            kind: 'url',
          });
        } else {
          nextUrlItems.push({
            id: 'url-live',
            label: 'Live Website Reachable',
            detail: seoData.error || 'Could not reach URL',
            status: 'no',
            kind: 'url',
          });
        }
      } catch {
        nextUrlItems.push({
          id: 'url-live',
          label: 'Live Website Reachable',
          detail: 'Network error while testing website URL',
          status: 'no',
          kind: 'url',
        });
      }

      if (domainOnly) {
        try {
          const sslRes = await fetch('/api/check-ssl', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ domain: domainOnly }),
          });
          const sslData = (await sslRes.json()) as {
            ok?: boolean;
            valid?: boolean;
            daysRemaining?: number | null;
            issuer?: string | null;
            error?: string | null;
          };
          nextUrlItems.push({
            id: 'url-ssl',
            label: 'SSL Certificate Valid',
            detail:
              sslRes.ok && sslData.ok && sslData.valid
                ? `${sslData.daysRemaining ?? '?'} days left${sslData.issuer ? ` · ${sslData.issuer}` : ''}`
                : sslData.error || 'SSL certificate not valid or not found',
            status: sslRes.ok && sslData.ok && sslData.valid ? 'yes' : 'no',
            kind: 'url',
          });
        } catch {
          nextUrlItems.push({
            id: 'url-ssl',
            label: 'SSL Certificate Valid',
            detail: 'SSL check failed',
            status: 'no',
            kind: 'url',
          });
        }
      }
    }

    setUrlResults(nextUrlItems);
    setLastRunAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    setRunning(false);

    const allChecked = [...nextSystem, ...nextUrlItems];
    const yesCount = allChecked.filter((i) => i.status === 'yes').length;
    const noCount = allChecked.filter((i) => i.status === 'no').length;
    setNotice({
      type: noCount === 0 ? 'success' : 'info',
      message: `Live testing finished: ${yesCount} YES (Green), ${noCount} NO (Red).`,
    });
  };

  const handleAddManualTest = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newTestLabel.trim().slice(0, 80);
    if (!label) return;
    setManualTests((prev) => [
      ...prev,
      { id: `m_${Date.now()}`, label, status: 'no' },
    ]);
    setNewTestLabel('');
    setNotice({ type: 'success', message: `Added test item "${label}".` });
  };

  const handleToggleManual = (id: string, nextStatus: 'yes' | 'no') => {
    setManualTests((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status: nextStatus } : item))
    );
  };

  const handleRemoveManual = (id: string) => {
    setManualTests((prev) => prev.filter((item) => item.id !== id));
    setNotice({ type: 'info', message: 'Deleted test item.' });
  };

  const renderDeleteBtn = (id: string, onAccept: () => void, label = 'Delete') => {
    if (confirmDeleteId === id) {
      return (
        <span className="inline-flex items-center gap-1.5 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => {
              onAccept();
              setConfirmDeleteId(null);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 min-h-[30px] rounded-md bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 cursor-pointer whitespace-nowrap"
          >
            <Check className="w-3 h-3" />
            Accept Delete
          </button>
          <button
            type="button"
            onClick={() => setConfirmDeleteId(null)}
            className="px-2 py-1 min-h-[30px] rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs text-[var(--text-secondary)] hover:text-white cursor-pointer whitespace-nowrap"
          >
            Cancel
          </button>
        </span>
      );
    }
    return (
      <button
        type="button"
        onClick={() => setConfirmDeleteId(id)}
        className="inline-flex items-center gap-1 px-2.5 py-1 min-h-[30px] rounded-md border border-rose-500/45 bg-rose-950/35 text-xs font-medium text-rose-200 hover:bg-rose-900/50 cursor-pointer whitespace-nowrap shrink-0"
      >
        <Trash2 className="w-3 h-3" />
        {label}
      </button>
    );
  };

  const combinedStats = useMemo(() => {
    const all = [
      ...systemResults.map((i) => i.status),
      ...urlResults.map((i) => i.status),
      ...manualTests.map((i) => i.status),
    ];
    const yes = all.filter((s) => s === 'yes').length;
    const no = all.filter((s) => s === 'no').length;
    const total = all.length;
    const yesPct = total > 0 ? Math.round((yes / total) * 100) : 0;
    return { yes, no, total, yesPct };
  }, [systemResults, urlResults, manualTests]);

  return (
    <Panel className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--accent-gold)]">
            <ShieldCheck className="w-4 h-4" />
            <span>Website Testing · Red / Green · YES / NO</span>
          </div>
          <h2 className="text-lg sm:text-xl font-semibold text-[var(--text-primary)] mt-1">
            Live Website Testing Checklist
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Run real checks on your dashboard and live website URL. Green means YES (pass); Red means NO (needs attention).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/60 bg-emerald-950/50 text-xs font-bold text-emerald-200 tabular-nums">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
            YES: {combinedStats.yes}
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-500/60 bg-rose-950/50 text-xs font-bold text-rose-200 tabular-nums">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
            NO: {combinedStats.no}
          </span>
          {urlResults.length > 0 &&
            renderDeleteBtn(
              'clear-url-results',
              () => {
                setUrlResults([]);
                setTestUrl('');
                setNotice({ type: 'info', message: 'Cleared live URL test results.' });
              },
              'Delete Results'
            )}
        </div>
      </div>

      {/* Green vs Red progress bar */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] tabular-nums">
          <span>
            Overall Pass Rate: <strong className="text-[var(--text-primary)]">{combinedStats.yesPct}%</strong> ({combinedStats.yes}/{combinedStats.total})
          </span>
          {lastRunAt && <span className="text-[var(--text-muted)]">Last tested at {lastRunAt}</span>}
        </div>
        <div className="h-3 w-full rounded-full overflow-hidden bg-rose-600/75 border border-[var(--border-subtle)] flex">
          <div
            className="h-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${combinedStats.yesPct}%` }}
          />
        </div>
      </div>

      {notice && <NoticeBanner type={notice.type} message={notice.message} onClose={() => setNotice(null)} />}

      {/* URL Input + Run All Tests */}
      <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
        <div className="relative flex-1 min-w-0">
          <Globe className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="url"
            value={testUrl}
            onChange={(e) => setTestUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleRunAllTests();
              }
            }}
            placeholder="Optional: enter live website URL to test (e.g. https://your-site.netlify.app)"
            className={`${inputCls} !pl-9`}
          />
        </div>
        <GoldButton onClick={() => void handleRunAllTests()} disabled={running} className="min-h-[42px]">
          {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          {running ? 'Testing…' : 'Run All Tests'}
        </GoldButton>
      </div>

      {/* Live Automated Checks Grid */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
          Automatic Live Checks
        </h3>
        <div className="grid md:grid-cols-2 gap-2.5">
          {[...systemResults, ...urlResults].map((item) => (
            <div
              key={item.id}
              className={`rounded-xl border px-3.5 py-3 flex items-center justify-between gap-3 ${
                item.status === 'yes'
                  ? 'border-emerald-500/45 bg-emerald-950/20'
                  : item.status === 'no'
                  ? 'border-rose-500/45 bg-rose-950/20'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]'
              }`}
            >
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                  {item.label}
                </div>
                <div className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                  {item.detail}
                </div>
              </div>
              <YesNoBadge status={item.status} />
            </div>
          ))}
        </div>
      </div>

      {/* Interactive Manual YES / NO Testing Checklist */}
      <div className="space-y-3 pt-2 border-t border-[var(--border-subtle)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
            Manual Test Sign-Off (Tap YES or NO)
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <SubtleButton
              onClick={() => {
                setManualTests(DEFAULT_MANUAL_TESTS);
                setNotice({ type: 'info', message: 'Reset manual test checklist to defaults.' });
              }}
              className="!min-h-[32px] !px-2.5 !text-xs"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </SubtleButton>
            {manualTests.length > 0 &&
              renderDeleteBtn(
                'clear-manual-all',
                () => {
                  setManualTests([]);
                  setNotice({ type: 'info', message: 'Deleted all manual test items.' });
                },
                'Delete All'
              )}
          </div>
        </div>

        <form onSubmit={handleAddManualTest} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={newTestLabel}
            onChange={(e) => setNewTestLabel(e.target.value)}
            placeholder="Add custom test item (e.g. Login page checked, Payment link tested)…"
            className={`${inputCls} !min-h-[38px] !py-1.5 flex-1`}
          />
          <SubtleButton type="submit" className="!min-h-[38px] !text-xs">
            <Plus className="w-3.5 h-3.5" />
            Add Test
          </SubtleButton>
        </form>

        {manualTests.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-6 text-center text-xs text-[var(--text-muted)]">
            No manual test items. Add one above or click Reset.
          </div>
        ) : (
          <div className="space-y-2">
            {manualTests.map((item) => (
              <div
                key={item.id}
                className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 ${
                  item.status === 'yes'
                    ? 'border-emerald-500/45 bg-emerald-950/20'
                    : 'border-rose-500/45 bg-rose-950/20'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      item.status === 'yes' ? 'bg-emerald-400' : 'bg-rose-400'
                    }`}
                  />
                  <span className="text-sm font-medium text-[var(--text-primary)] truncate">
                    {item.label}
                  </span>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5">
                    <button
                      type="button"
                      onClick={() => handleToggleManual(item.id, 'yes')}
                      className={`inline-flex items-center gap-1 px-3 py-1 rounded-md text-xs font-bold cursor-pointer transition-colors ${
                        item.status === 'yes'
                          ? 'bg-emerald-600 text-white'
                          : 'text-emerald-300/70 hover:text-emerald-200'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      YES
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleManual(item.id, 'no')}
                      className={`inline-flex items-center gap-1 px-3 py-1 rounded-md text-xs font-bold cursor-pointer transition-colors ${
                        item.status === 'no'
                          ? 'bg-rose-600 text-white'
                          : 'text-rose-300/70 hover:text-rose-200'
                      }`}
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      NO
                    </button>
                  </div>
                  {renderDeleteBtn(`del-${item.id}`, () => handleRemoveManual(item.id), 'Delete')}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Panel>
  );
}
