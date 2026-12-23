import { useEffect, useMemo, useState } from 'react';
import {
  SearchCheck,
  RefreshCw,
  Trash2,
  Check,
  Calendar,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Info,
  Loader2,
  Lightbulb,
} from 'lucide-react';
import { Panel, GoldButton, NoticeBanner, inputCls } from './ui';

export interface AuditCheckItem {
  label: string;
  pass: boolean;
  detail: string;
}

export interface AuditSnapshot {
  id: string;
  timestamp: string;
  url: string;
  statusCode: number;
  responseTimeMs: number;
  isHttps: boolean;
  mobileFriendly: boolean;
  robotsTxtFound: boolean;
  sitemapFound: boolean;
  score: number;
  checks: AuditCheckItem[];
}

const STORAGE_KEY = 'sdl_seo_audit_snapshots_v1';
const ACCEPTED_TIPS_KEY = 'sdl_seo_accepted_tips_v1';

const CRITICAL_LABELS = new Set(['HTTPS Secure', 'Page Title (10–65 chars)', 'Mobile Viewport Meta', 'HTTP Status OK']);
const WARNING_LABELS = new Set(['Meta Description (50–160 chars)', 'Single H1 Heading', 'Canonical Link Tag']);

const TIP_GUIDES: Record<string, string> = {
  'HTTPS Secure': 'Enable free automatic SSL/HTTPS in your hosting dashboard (Netlify, Cloudflare Pages, or Vercel) and redirect HTTP to HTTPS.',
  'Page Title (10–65 chars)': 'Set a clear, keyword-rich Page Title between 10 and 65 characters in Google Search Appearance Fields above.',
  'Meta Description (50–160 chars)': 'Write a concise summary (50–160 characters) describing your main offer and WhatsApp/contact call-to-action.',
  'Mobile Viewport Meta': 'Include <meta name="viewport" content="width=device-width, initial-scale=1.0"> inside your HTML <head> so mobile screens render cleanly.',
  'Single H1 Heading': 'Use exactly one main <h1> heading per page for clear Google search structure.',
  'Canonical Link Tag': 'Add the generated <link rel="canonical" ...> tag from above to prevent duplicate URL indexing.',
  'OpenGraph Title': 'Include <meta property="og:title" ...> so links look sharp when shared on WhatsApp, Facebook, and LinkedIn.',
  'OpenGraph Image': 'Add an <meta property="og:image" ...> URL pointing to a public logo or banner image.',
  'Image Alt Coverage': 'Add descriptive alt="..." attributes to every <img> tag for accessibility and Google Images SEO.',
  'robots.txt File': 'Download robots.txt from the card above and upload it to your website root folder.',
  'sitemap.xml File': 'Download sitemap.xml from the card above, upload it to your website root, and submit it inside Google Search Console.',
  'HTTP Status OK': 'Ensure your published website returns HTTP 200 without broken links or server errors.',
};

function expandChecks(snap: AuditSnapshot): AuditCheckItem[] {
  const base = Array.isArray(snap.checks) ? [...snap.checks] : [];
  const hasRobots = base.some((c) => c.label === 'robots.txt File');
  const hasSitemap = base.some((c) => c.label === 'sitemap.xml File');
  const hasStatus = base.some((c) => c.label === 'HTTP Status OK');
  if (!hasStatus) {
    base.unshift({
      label: 'HTTP Status OK',
      pass: snap.statusCode >= 200 && snap.statusCode < 400,
      detail: `HTTP ${snap.statusCode}`,
    });
  }
  if (!hasRobots) {
    base.push({
      label: 'robots.txt File',
      pass: Boolean(snap.robotsTxtFound),
      detail: snap.robotsTxtFound ? 'Found' : 'Missing',
    });
  }
  if (!hasSitemap) {
    base.push({
      label: 'sitemap.xml File',
      pass: Boolean(snap.sitemapFound),
      detail: snap.sitemapFound ? 'Found' : 'Missing',
    });
  }
  return base;
}

function summarize(snap: AuditSnapshot) {
  const checks = expandChecks(snap);
  let passed = 0;
  let errors = 0;
  let warnings = 0;
  let notices = 0;
  const failedMap = new Map<string, string>();
  const allMap = new Map<string, AuditCheckItem>();
  for (const c of checks) {
    allMap.set(c.label, c);
    if (c.pass) {
      passed += 1;
    } else {
      if (CRITICAL_LABELS.has(c.label)) errors += 1;
      else if (WARNING_LABELS.has(c.label)) warnings += 1;
      else notices += 1;
      failedMap.set(c.label, c.detail);
    }
  }
  return { total: checks.length, passed, errors, warnings, notices, failedMap, allMap, checks };
}

function loadSnapshots(): AuditSnapshot[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AuditSnapshot[]) : [];
  } catch {
    return [];
  }
}

function loadAcceptedTips(): string[] {
  try {
    const raw = localStorage.getItem(ACCEPTED_TIPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function formatSnapLabel(snap: AuditSnapshot): string {
  const d = new Date(snap.timestamp);
  const stamp = Number.isNaN(d.getTime())
    ? snap.timestamp
    : d.toLocaleString(undefined, {
        month: 'short',
        day: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
  let host = snap.url;
  try {
    host = new URL(snap.url).hostname;
  } catch {
    // keep raw
  }
  return `${stamp} · ${snap.score}% · ${host}`;
}

function HealthGauge({ score, delta }: { score: number; delta?: number }) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const r = 42;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;
  const isStrong = clamped >= 80;
  const isDecent = clamped >= 50 && clamped < 80;
  const stroke = isStrong ? '#4ade80' : isDecent ? '#facc15' : '#fb7185';
  const badge = isStrong ? 'STRONG' : isDecent ? 'DECENT' : 'NEEDS FIX';
  const badgeCls = isStrong ? 'text-emerald-400' : isDecent ? 'text-[#fde047]' : 'text-rose-400';

  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative w-28 h-28 flex items-center justify-center">
        <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
          <circle cx="50" cy="50" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="8" />
          <circle
            cx="50"
            cy="50"
            r={r}
            fill="none"
            stroke={stroke}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={offset}
            className="transition-all duration-500"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          {delta !== undefined && delta !== 0 && (
            <span className={`text-[10px] font-bold tabular-nums ${delta > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {delta > 0 ? `▲ +${delta}` : `▼ ${delta}`}
            </span>
          )}
          <span className="text-2xl font-bold tabular-nums text-[var(--text-primary)] leading-none">{clamped}</span>
        </div>
      </div>
      <span className={`text-[11px] font-bold tracking-wider ${badgeCls}`}>{badge}</span>
    </div>
  );
}

export function AuditComparisonPanel({ defaultUrl }: { defaultUrl?: string }) {
  const [snapshots, setSnapshots] = useState<AuditSnapshot[]>(() => loadSnapshots());
  const [acceptedTips, setAcceptedTips] = useState<string[]>(() => loadAcceptedTips());
  const [auditUrl, setAuditUrl] = useState(defaultUrl || '');
  const [running, setRunning] = useState(false);
  const [baselineId, setBaselineId] = useState<string>(() => {
    const init = loadSnapshots();
    return init.length >= 2 ? init[1].id : init[0]?.id || '';
  });
  const [currentId, setCurrentId] = useState<string>(() => loadSnapshots()[0]?.id || '');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  useEffect(() => {
    if (!auditUrl && defaultUrl) setAuditUrl(defaultUrl);
  }, [defaultUrl]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshots.slice(0, 20)));
    } catch {
      // ignore storage quota errors
    }
  }, [snapshots]);

  useEffect(() => {
    try {
      localStorage.setItem(ACCEPTED_TIPS_KEY, JSON.stringify(acceptedTips));
    } catch {
      // ignore storage quota errors
    }
  }, [acceptedTips]);

  const runLiveAudit = async (overrideUrl?: string) => {
    const target = (overrideUrl ?? auditUrl).trim();
    if (!target) {
      setNotice({ type: 'error', message: 'Enter a public website URL (e.g. https://example.com) to run a real audit.' });
      return;
    }
    setRunning(true);
    setNotice(null);
    try {
      const res = await fetch('/api/check-seo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: target }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setNotice({ type: 'error', message: data.error || 'Could not audit this website URL.' });
        return;
      }
      const nextSnap: AuditSnapshot = {
        id: `audit_${Date.now()}`,
        timestamp: new Date().toISOString(),
        url: data.url,
        statusCode: Number(data.statusCode || 0),
        responseTimeMs: Number(data.responseTimeMs || 0),
        isHttps: Boolean(data.isHttps),
        mobileFriendly: Boolean(data.mobileFriendly),
        robotsTxtFound: Boolean(data.robotsTxtFound),
        sitemapFound: Boolean(data.sitemapFound),
        score: Number(data.score || 0),
        checks: Array.isArray(data.checks) ? data.checks : [],
      };
      const prevCurrent = currentId || snapshots[0]?.id || '';
      setSnapshots((prev) => [nextSnap, ...prev].slice(0, 20));
      setBaselineId(prevCurrent || nextSnap.id);
      setCurrentId(nextSnap.id);
      setAuditUrl(data.url);
      setNotice({
        type: 'success',
        message: `Live audit saved (${nextSnap.score}% health score · ${nextSnap.responseTimeMs} ms). Compare any two snapshots below.`,
      });
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Audit request failed.' });
    } finally {
      setRunning(false);
    }
  };

  const baselineSnap = snapshots.find((s) => s.id === baselineId) || snapshots[1] || snapshots[0] || null;
  const currentSnap = snapshots.find((s) => s.id === currentId) || snapshots[0] || null;

  const comparison = useMemo(() => {
    if (!currentSnap) return null;
    const curr = summarize(currentSnap);
    const base = baselineSnap ? summarize(baselineSnap) : null;
    const hasPair = Boolean(base && baselineSnap && baselineSnap.id !== currentSnap.id);

    const diffByCategory = (cat: 'error' | 'warning' | 'notice') => {
      if (!hasPair || !base) return { fixed: 0, added: 0 };
      let fixed = 0;
      let added = 0;
      const inCat = (label: string) =>
        cat === 'error'
          ? CRITICAL_LABELS.has(label)
          : cat === 'warning'
          ? WARNING_LABELS.has(label)
          : !CRITICAL_LABELS.has(label) && !WARNING_LABELS.has(label);

      for (const [label] of base.failedMap) {
        if (inCat(label) && !curr.failedMap.has(label)) fixed += 1;
      }
      for (const [label] of curr.failedMap) {
        if (inCat(label) && !base.failedMap.has(label)) added += 1;
      }
      return { fixed, added };
    };

    return {
      curr,
      base,
      hasPair,
      scoreDelta: hasPair && base ? currentSnap.score - baselineSnap!.score : undefined,
      errDiff: diffByCategory('error'),
      warnDiff: diffByCategory('warning'),
      noteDiff: diffByCategory('notice'),
    };
  }, [baselineSnap, currentSnap]);

  const toggleAcceptTip = (label: string) => {
    setAcceptedTips((prev) => (prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label]));
  };

  const renderDeleteBtn = (id: string, onAccept: () => void, label = 'Delete') => {
    if (confirmDeleteId === id) {
      return (
        <div className="inline-flex items-center gap-1.5 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => {
              onAccept();
              setConfirmDeleteId(null);
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
          >
            <Check className="w-3.5 h-3.5" />
            Accept Delete
          </button>
          <button
            type="button"
            onClick={() => setConfirmDeleteId(null)}
            className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:text-white cursor-pointer whitespace-nowrap"
          >
            Cancel
          </button>
        </div>
      );
    }
    return (
      <button
        type="button"
        onClick={() => setConfirmDeleteId(id)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/45 bg-rose-950/35 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-900/55 cursor-pointer whitespace-nowrap shrink-0"
      >
        <Trash2 className="w-3.5 h-3.5" />
        {label}
      </button>
    );
  };

  const deltaPill = (val: number, lowerIsBetter = false) => {
    if (val === 0) return null;
    const good = lowerIsBetter ? val < 0 : val > 0;
    return (
      <span className={`ml-1.5 text-[11px] font-semibold tabular-nums ${good ? 'text-emerald-400' : 'text-rose-400'}`}>
        {val > 0 ? `▲ ${val}` : `▼ ${Math.abs(val)}`}
      </span>
    );
  };

  return (
    <Panel className="space-y-5">
      {/* Header matching Crawl Comparison Screenshot */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">
            Website Audit &amp; Crawl Comparison
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
            Run real server-side SEO audits, compare any two timestamped crawl snapshots side by side, and accept automatic improvement tips.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {currentSnap && (
            <button
              type="button"
              disabled={running}
              onClick={() => void runLiveAudit(currentSnap.url)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent-gold)]/55 bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold text-[#fde047] hover:border-[var(--accent-gold)] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${running ? 'animate-spin' : ''}`} />
              Restart Audit
            </button>
          )}
          {renderDeleteBtn('audit-all', () => {
            setSnapshots([]);
            setAcceptedTips([]);
            setBaselineId('');
            setCurrentId('');
            setNotice({ type: 'info', message: 'Cleared all saved audit snapshots and accepted tips.' });
          })}
        </div>
      </div>

      {notice && <NoticeBanner type={notice.type} message={notice.message} onClose={() => setNotice(null)} />}

      {/* URL Input & Run Live Audit */}
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          className={inputCls}
          value={auditUrl}
          onChange={(e) => setAuditUrl(e.target.value)}
          placeholder="https://yourwebsite.com"
          aria-label="Website URL to audit"
        />
        <GoldButton onClick={() => void runLiveAudit()} disabled={running}>
          {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <SearchCheck className="w-4 h-4" />}
          {running ? 'Auditing…' : 'Run Live Audit'}
        </GoldButton>
      </div>

      {!currentSnap || !comparison ? (
        <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] py-10 px-4 text-center space-y-2">
          <SearchCheck className="w-7 h-7 text-[var(--accent-gold)] mx-auto opacity-80" />
          <div className="text-sm font-semibold text-[var(--text-primary)]">No Real Audit Snapshots Yet</div>
          <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
            Enter a published public URL above and click <strong>Run Live Audit</strong>. Every scan saves a real timestamped snapshot so you can compare Health Score, fixed issues, and new issues over time.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Snapshot A / B Date Pickers matching Screenshot Red Box */}
          <div className="grid sm:grid-cols-2 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                <Calendar className="w-3.5 h-3.5 text-[#fde047]" />
                Baseline Audit (Snapshot A)
              </div>
              <select
                className={inputCls}
                value={baselineSnap?.id || ''}
                onChange={(e) => setBaselineId(e.target.value)}
              >
                {snapshots.map((s) => (
                  <option key={s.id} value={s.id}>
                    {formatSnapLabel(s)}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                <Calendar className="w-3.5 h-3.5 text-emerald-400" />
                Current Audit (Snapshot B)
              </div>
              <select
                className={inputCls}
                value={currentSnap.id}
                onChange={(e) => setCurrentId(e.target.value)}
              >
                {snapshots.map((s) => (
                  <option key={s.id} value={s.id}>
                    {formatSnapLabel(s)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Health Score Comparison Gauges */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 sm:p-5">
            <div className="grid sm:grid-cols-3 gap-4 items-center">
              <div>
                <div className="text-sm font-semibold text-[var(--text-primary)]">Health Score</div>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 break-all">{currentSnap.url}</p>
                <p className="text-[11px] text-[var(--text-muted)] mt-1">
                  {comparison.hasPair ? 'Comparing Snapshot A vs Snapshot B' : 'Run a second audit after making changes to see Fixed / New diff.'}
                </p>
              </div>
              <div className="flex flex-col items-center">
                <span className="text-[11px] text-[var(--text-muted)] mb-1">Baseline</span>
                <HealthGauge score={baselineSnap ? baselineSnap.score : currentSnap.score} />
              </div>
              <div className="flex flex-col items-center">
                <span className="text-[11px] text-[var(--text-muted)] mb-1">Current</span>
                <HealthGauge score={currentSnap.score} delta={comparison.scoreDelta} />
              </div>
            </div>
          </div>

          {/* Results Comparison Table matching Screenshot Columns */}
          <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
            <table className="w-full text-xs text-left">
              <thead className="bg-[var(--bg-sidebar)] text-[11px] uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Results</th>
                  <th className="px-3 py-3 font-semibold">Baseline</th>
                  <th className="px-3 py-3 font-semibold">Current</th>
                  <th className="px-3 py-3 font-semibold text-emerald-400">Fixed</th>
                  <th className="px-3 py-3 font-semibold text-rose-400">New</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]/70 bg-[var(--bg-canvas)]">
                <tr>
                  <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                    <span className="inline-flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      Passed checks
                    </span>
                  </td>
                  <td className="px-3 py-3 tabular-nums text-[var(--text-secondary)]">
                    {comparison.base ? `${comparison.base.passed}/${comparison.base.total}` : '—'}
                  </td>
                  <td className="px-3 py-3 tabular-nums font-semibold text-[var(--text-primary)]">
                    {comparison.curr.passed}/{comparison.curr.total}
                    {comparison.hasPair && comparison.base && deltaPill(comparison.curr.passed - comparison.base.passed)}
                  </td>
                  <td className="px-3 py-3 text-[var(--text-muted)]">—</td>
                  <td className="px-3 py-3 text-[var(--text-muted)]">—</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                    <span className="inline-flex items-center gap-2">
                      <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                      Errors (Critical)
                    </span>
                  </td>
                  <td className="px-3 py-3 tabular-nums text-[var(--text-secondary)]">
                    {comparison.base ? comparison.base.errors : '—'}
                  </td>
                  <td className="px-3 py-3 tabular-nums font-semibold text-[var(--text-primary)]">
                    {comparison.curr.errors}
                    {comparison.hasPair && comparison.base && deltaPill(comparison.curr.errors - comparison.base.errors, true)}
                  </td>
                  <td className="px-3 py-3 tabular-nums font-semibold text-emerald-400">
                    {comparison.hasPair ? comparison.errDiff.fixed : '—'}
                  </td>
                  <td className="px-3 py-3 tabular-nums font-semibold text-rose-400">
                    {comparison.hasPair ? comparison.errDiff.added : '—'}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                    <span className="inline-flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-[#fde047] shrink-0" />
                      Warnings
                    </span>
                  </td>
                  <td className="px-3 py-3 tabular-nums text-[var(--text-secondary)]">
                    {comparison.base ? comparison.base.warnings : '—'}
                  </td>
                  <td className="px-3 py-3 tabular-nums font-semibold text-[var(--text-primary)]">
                    {comparison.curr.warnings}
                    {comparison.hasPair && comparison.base && deltaPill(comparison.curr.warnings - comparison.base.warnings, true)}
                  </td>
                  <td className="px-3 py-3 tabular-nums font-semibold text-emerald-400">
                    {comparison.hasPair ? comparison.warnDiff.fixed : '—'}
                  </td>
                  <td className="px-3 py-3 tabular-nums font-semibold text-rose-400">
                    {comparison.hasPair ? comparison.warnDiff.added : '—'}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                    <span className="inline-flex items-center gap-2">
                      <Info className="w-4 h-4 text-sky-400 shrink-0" />
                      Notices
                    </span>
                  </td>
                  <td className="px-3 py-3 tabular-nums text-[var(--text-secondary)]">
                    {comparison.base ? comparison.base.notices : '—'}
                  </td>
                  <td className="px-3 py-3 tabular-nums font-semibold text-[var(--text-primary)]">
                    {comparison.curr.notices}
                    {comparison.hasPair && comparison.base && deltaPill(comparison.curr.notices - comparison.base.notices, true)}
                  </td>
                  <td className="px-3 py-3 tabular-nums font-semibold text-emerald-400">
                    {comparison.hasPair ? comparison.noteDiff.fixed : '—'}
                  </td>
                  <td className="px-3 py-3 tabular-nums font-semibold text-rose-400">
                    {comparison.hasPair ? comparison.noteDiff.added : '—'}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-medium text-[var(--text-primary)]">Response Time</td>
                  <td className="px-3 py-3 tabular-nums text-[var(--text-secondary)]">
                    {baselineSnap ? `${baselineSnap.responseTimeMs} ms` : '—'}
                  </td>
                  <td className="px-3 py-3 tabular-nums font-semibold text-[var(--text-primary)]">
                    {currentSnap.responseTimeMs} ms
                    {comparison.hasPair && baselineSnap && deltaPill(currentSnap.responseTimeMs - baselineSnap.responseTimeMs, true)}
                  </td>
                  <td className="px-3 py-3 text-[var(--text-muted)]">—</td>
                  <td className="px-3 py-3 text-[var(--text-muted)]">—</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Automatic Software Accept Tips */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#fde047]">
                <Lightbulb className="w-4 h-4 shrink-0" />
                Automatic SEO Audit Checks &amp; Accept Tips
              </div>
              {renderDeleteBtn(
                'tips-clear',
                () => {
                  setAcceptedTips([]);
                  setNotice({ type: 'info', message: 'Cleared accepted tip marks.' });
                },
                'Delete Tips'
              )}
            </div>

            <div className="space-y-2">
              {comparison.curr.checks.map((c) => {
                const wasFailed = Boolean(comparison.hasPair && comparison.base?.failedMap.has(c.label));
                const isFixed = wasFailed && c.pass;
                const isNewIssue = Boolean(comparison.hasPair && !comparison.base?.failedMap.has(c.label) && !c.pass);
                const tipAccepted = acceptedTips.includes(c.label);
                return (
                  <div
                    key={c.label}
                    className={`rounded-xl border p-3.5 text-xs space-y-2 ${
                      c.pass
                        ? 'border-emerald-500/30 bg-emerald-950/15'
                        : isNewIssue
                        ? 'border-rose-500/40 bg-rose-950/15'
                        : 'border-amber-500/35 bg-amber-950/15'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                        {c.pass ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        ) : (
                          <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                        )}
                        {c.label}
                        {isFixed && (
                          <span className="px-2 py-0.5 rounded bg-emerald-600/25 border border-emerald-500/40 text-[10px] font-bold text-emerald-300">
                            FIXED ✓
                          </span>
                        )}
                        {isNewIssue && (
                          <span className="px-2 py-0.5 rounded bg-rose-600/25 border border-rose-500/40 text-[10px] font-bold text-rose-300">
                            NEW ISSUE
                          </span>
                        )}
                      </span>
                      <span className="text-[var(--text-secondary)]">{c.detail}</span>
                    </div>

                    {!c.pass && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-white/10">
                        <p className="text-[var(--text-secondary)] leading-relaxed flex-1 min-w-[200px]">
                          {TIP_GUIDES[c.label] || 'Review this check and re-run the audit after updating your website.'}
                        </p>
                        <button
                          type="button"
                          onClick={() => toggleAcceptTip(c.label)}
                          className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors shrink-0 ${
                            tipAccepted
                              ? 'bg-emerald-600 text-white'
                              : 'border border-[var(--accent-gold)]/55 bg-[var(--bg-elevated)] text-[#fde047] hover:bg-[var(--accent-gold)] hover:text-[#0c0716]'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          {tipAccepted ? 'Accepted ✓' : 'Accept Tip'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Saved Audit History with per-snapshot Delete */}
          {snapshots.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
              <div className="text-xs font-semibold text-[var(--text-secondary)]">
                Saved Audit Snapshots ({snapshots.length})
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {snapshots.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                  >
                    <span className="text-[var(--text-primary)] truncate">{formatSnapLabel(s)}</span>
                    {renderDeleteBtn(`snap-${s.id}`, () => {
                      const next = snapshots.filter((item) => item.id !== s.id);
                      setSnapshots(next);
                      if (currentId === s.id) setCurrentId(next[0]?.id || '');
                      if (baselineId === s.id) setBaselineId(next[1]?.id || next[0]?.id || '');
                    })}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}
