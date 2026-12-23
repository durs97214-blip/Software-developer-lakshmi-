import { useState } from 'react';
import {
  Activity,
  Server,
  ShieldCheck,
  Users,
  Search,
  Loader2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ExternalLink,
  Check,
  Trash2,
  X,
  RotateCw,
} from 'lucide-react';
import { Panel, GoldButton, SubtleButton, NoticeBanner, inputCls } from './ui';
import type { NavId } from '../types';

interface LiveSeoResponse {
  ok: boolean;
  url?: string;
  statusCode?: number;
  responseTimeMs?: number;
  isHttps?: boolean;
  title?: string;
  metaDescription?: string;
  viewport?: string;
  robotsMeta?: string;
  robotsTxtFound?: boolean;
  sitemapFound?: boolean;
  mobileFriendly?: boolean;
  score?: number;
  error?: string;
}

interface LiveSslResponse {
  ok: boolean;
  domain?: string;
  dnsResolved?: boolean;
  valid?: boolean;
  issuer?: string | null;
  protocol?: string | null;
  daysRemaining?: number | null;
  error?: string | null;
}

interface LiveCheckResult {
  domain: string;
  normalizedUrl: string;
  seo: LiveSeoResponse | null;
  ssl: LiveSslResponse | null;
  seoError: string | null;
  sslError: string | null;
  checkedAt: string;
  detailsAccepted?: boolean;
  googleAccepted?: boolean;
}

const HISTORY_KEY = 'lakshmi_live_checks_history_v1';

function loadHistory(): LiveCheckResult[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveHistory(items: LiveCheckResult[]) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 20)));
  } catch {
    // ignore storage errors
  }
}

function extractCleanHostname(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  try {
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    return new URL(withScheme).hostname.toLowerCase();
  } catch {
    return trimmed.replace(/^https?:\/\//i, '').split('/')[0].split(':')[0].toLowerCase();
  }
}

function detectHostHint(hostname: string): string {
  if (hostname.endsWith('.netlify.app')) return 'Netlify';
  if (hostname.endsWith('.vercel.app')) return 'Vercel';
  if (hostname.endsWith('.pages.dev')) return 'Cloudflare Pages';
  if (hostname.endsWith('.web.app') || hostname.endsWith('.firebaseapp.com')) return 'Firebase Hosting';
  if (hostname.endsWith('.github.io')) return 'GitHub Pages';
  if (hostname.endsWith('.hostingersite.com')) return 'Hostinger';
  return 'Custom / Standard Host';
}

export function LiveWebsiteCheckerCard({
  onNavigate,
}: {
  onNavigate: (id: NavId) => void;
}) {
  const [checkUrl, setCheckUrl] = useState('');
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<LiveCheckResult | null>(null);
  const [history, setHistory] = useState<LiveCheckResult[]>(() => loadHistory());
  const [confirmedOnGoogle, setConfirmedOnGoogle] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  const persistUpsert = (entry: LiveCheckResult) => {
    const next = [entry, ...history.filter((item) => item.domain !== entry.domain)].slice(0, 20);
    setHistory(next);
    saveHistory(next);
  };

  const runCheckFor = async (rawInput: string) => {
    setNotice(null);
    const trimmed = rawInput.trim();
    const hostname = extractCleanHostname(trimmed);
    if (!trimmed || !hostname || !hostname.includes('.')) {
      setNotice({
        type: 'error',
        message: 'Enter a valid live domain or URL (for example, example.com or https://yourbusiness.in).',
      });
      return;
    }

    const normalizedUrl = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    setCheckUrl(trimmed);
    setChecking(true);
    setConfirmedOnGoogle(false);

    try {
      const [seoRes, sslRes] = await Promise.all([
        fetch('/api/check-seo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: normalizedUrl }),
        })
          .then(async (r) => ({ ok: r.ok, data: (await r.json()) as LiveSeoResponse }))
          .catch((err) => ({
            ok: false,
            data: {
              ok: false,
              error: err instanceof Error ? err.message : 'SEO check failed.',
            } as LiveSeoResponse,
          })),
        fetch('/api/check-ssl', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ domain: hostname }),
        })
          .then(async (r) => ({ ok: r.ok, data: (await r.json()) as LiveSslResponse }))
          .catch((err) => ({
            ok: false,
            data: {
              ok: false,
              error: err instanceof Error ? err.message : 'SSL check failed.',
            } as LiveSslResponse,
          })),
      ]);

      const existing = history.find((h) => h.domain === hostname);
      const entry: LiveCheckResult = {
        domain: hostname,
        normalizedUrl: seoRes.data?.url || normalizedUrl,
        seo: seoRes.ok && seoRes.data?.ok ? seoRes.data : null,
        ssl: sslRes.ok && sslRes.data?.ok ? sslRes.data : null,
        seoError: !seoRes.ok || !seoRes.data?.ok ? seoRes.data?.error || 'Could not reach website.' : null,
        sslError: !sslRes.ok || !sslRes.data?.ok ? sslRes.data?.error || 'SSL check unavailable.' : null,
        checkedAt: new Date().toLocaleTimeString(),
        detailsAccepted: existing?.detailsAccepted,
        googleAccepted: existing?.googleAccepted,
      };
      setResult(entry);
      persistUpsert(entry);
    } finally {
      setChecking(false);
    }
  };

  const handleAcceptDetails = () => {
    if (!result) return;
    const updated: LiveCheckResult = { ...result, detailsAccepted: true };
    setResult(updated);
    persistUpsert(updated);
    setNotice({
      type: 'success',
      message: `Accepted live verification details for ${result.domain}.`,
    });
  };

  const handleAcceptGoogleActive = () => {
    if (!result || !confirmedOnGoogle) return;
    const updated: LiveCheckResult = {
      ...result,
      detailsAccepted: true,
      googleAccepted: true,
    };
    setResult(updated);
    persistUpsert(updated);
    setNotice({
      type: 'success',
      message: `Confirmed Google Search status for ${result.domain}.`,
    });
  };

  const handleDeleteCurrentResult = () => {
    if (!result) return;
    const removedDomain = result.domain;
    const next = history.filter((item) => item.domain !== removedDomain);
    setHistory(next);
    saveHistory(next);
    setResult(null);
    setConfirmedOnGoogle(false);
    setNotice({
      type: 'info',
      message: `Deleted check record for ${removedDomain}.`,
    });
  };

  const handleDeleteHistoryItem = (domain: string) => {
    const next = history.filter((item) => item.domain !== domain);
    setHistory(next);
    saveHistory(next);
    if (result?.domain === domain) {
      setResult(null);
      setConfirmedOnGoogle(false);
    }
    setNotice({
      type: 'info',
      message: `Deleted ${domain} from checked websites.`,
    });
  };

  const handleClearAllHistory = () => {
    setHistory([]);
    saveHistory([]);
    setResult(null);
    setCheckUrl('');
    setConfirmedOnGoogle(false);
    setNotice({
      type: 'info',
      message: 'Cleared all checked website records.',
    });
  };

  const isWebsiteLive = Boolean(
    result?.seo && (result.seo.statusCode ?? 0) >= 200 && (result.seo.statusCode ?? 0) < 400
  );
  const isCrawlable = Boolean(result?.seo && !/noindex/i.test(result.seo.robotsMeta || ''));
  const hasMetaDesc = Boolean(result?.seo?.metaDescription && result.seo.metaDescription.trim().length > 0);
  const hasViewport = Boolean(result?.seo?.mobileFriendly);
  const hasRobots = Boolean(result?.seo?.robotsTxtFound);
  const hasSitemap = Boolean(result?.seo?.sitemapFound);

  const googleSearchHref = result?.domain
    ? `https://www.google.com/search?q=${encodeURIComponent(`site:${result.domain}`)}`
    : 'https://www.google.com/';
  const searchConsoleHref = 'https://search.google.com/search-console';
  const openSiteHref = result?.normalizedUrl || '';

  return (
    <Panel className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[var(--accent-gold)]">
            <Activity className="w-4 h-4 shrink-0" />
            <span>Live Website Active &amp; Google Search Checker</span>
          </div>
          <h2 className="text-xl font-semibold text-[var(--text-primary)] leading-snug">
            Check If Website Is Live, View All Details &amp; Accept Google Search
          </h2>
        </div>

        {(result || history.length > 0) && (
          <button
            type="button"
            onClick={handleClearAllHistory}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-500/40 bg-rose-950/30 text-xs font-medium text-rose-200 hover:bg-rose-900/45 transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear All
          </button>
        )}
      </div>

      {notice && (
        <NoticeBanner
          type={notice.type}
          message={notice.message}
          onClose={() => setNotice(null)}
        />
      )}

      <div className="flex flex-wrap gap-2">
        <SubtleButton
          onClick={() => onNavigate('hosting')}
          className="text-xs min-h-[36px] px-3 py-1.5"
        >
          <Server className="w-3.5 h-3.5 text-[var(--accent-gold)]" />
          Hostinger / Domains
        </SubtleButton>
        <SubtleButton
          onClick={() => onNavigate('ssl')}
          className="text-xs min-h-[36px] px-3 py-1.5"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent-gold)]" />
          SSL Check
        </SubtleButton>
        <SubtleButton
          onClick={() => onNavigate('customers')}
          className="text-xs min-h-[36px] px-3 py-1.5"
        >
          <Users className="w-3.5 h-3.5 text-[var(--accent-gold)]" />
          Customers
        </SubtleButton>
      </div>

      <div className="space-y-2.5">
        <div className="relative">
          <input
            type="url"
            className={`${inputCls} pr-10`}
            value={checkUrl}
            onChange={(e) => setCheckUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void runCheckFor(checkUrl);
            }}
            placeholder="https://clientdomain.com or example.com"
          />
          {checkUrl && (
            <button
              type="button"
              onClick={() => setCheckUrl('')}
              aria-label="Clear URL input"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <GoldButton
            onClick={() => void runCheckFor(checkUrl)}
            disabled={checking}
            className="flex-1 min-h-[44px]"
          >
            {checking ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Search className="w-4 h-4" />
            )}
            {checking ? 'Checking Live Status & SSL…' : 'Check Live & Google'}
          </GoldButton>
          <button
            type="button"
            onClick={() => {
              if (result) {
                handleDeleteCurrentResult();
                setCheckUrl('');
              } else {
                handleClearAllHistory();
              }
            }}
            className="inline-flex items-center justify-center gap-2 px-5 min-h-[44px] rounded-lg border border-rose-500/50 bg-rose-950/40 text-sm font-semibold text-rose-200 hover:bg-rose-900/55 hover:border-rose-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            Delete
          </button>
        </div>
      </div>

      {result && (
        <div className="space-y-3.5 pt-2 border-t border-[var(--border-subtle)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-[var(--text-secondary)]">
              Checked <strong className="text-[var(--text-primary)]">{result.domain}</strong> at {result.checkedAt}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void runCheckFor(result.normalizedUrl)}
                disabled={checking}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs text-[var(--text-secondary)] hover:text-[var(--accent-gold)] hover:border-[var(--accent-gold)]/50 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                Re-check
              </button>
              <button
                type="button"
                onClick={handleDeleteCurrentResult}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-rose-500/45 bg-rose-950/35 text-xs font-medium text-rose-200 hover:bg-rose-900/50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            </div>
          </div>

          {(result.seoError || result.sslError) && !result.seo && !result.ssl && (
            <NoticeBanner
              type="error"
              message={result.seoError || result.sslError || 'Unable to inspect this domain.'}
            />
          )}

          {/* 2x2 Diagnostic Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div
              className={`rounded-xl border p-3.5 space-y-1 ${
                isWebsiteLive
                  ? 'bg-emerald-950/35 border-emerald-700/50'
                  : 'bg-rose-950/35 border-rose-700/50'
              }`}
            >
              <div className="text-[11px] text-[var(--text-secondary)]">Website Status</div>
              <div
                className={`flex items-center gap-1.5 text-sm font-semibold ${
                  isWebsiteLive ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {isWebsiteLive ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{isWebsiteLive ? 'Active' : 'Not Active'}</span>
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {result.seo
                  ? `HTTP ${result.seo.statusCode}`
                  : result.seoError
                    ? 'Unreachable'
                    : 'Pending'}
              </div>
            </div>

            <div
              className={`rounded-xl border p-3.5 space-y-1 ${
                result.ssl?.valid
                  ? 'bg-emerald-950/35 border-emerald-700/50'
                  : 'bg-[var(--bg-canvas)] border-[var(--border-subtle)]'
              }`}
            >
              <div className="text-[11px] text-[var(--text-secondary)]">SSL / HTTPS</div>
              <div
                className={`text-sm font-semibold ${
                  result.ssl?.valid ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {result.ssl?.valid ? 'Valid HTTPS' : result.sslError ? 'Unavailable' : 'Not Verified'}
              </div>
              <div className="text-[11px] text-[var(--text-muted)] truncate">
                {result.ssl?.issuer
                  ? `${result.ssl.issuer}${
                      typeof result.ssl.daysRemaining === 'number'
                        ? ` · ${result.ssl.daysRemaining}d left`
                        : ''
                    }`
                  : result.ssl?.error || result.sslError || '—'}
              </div>
            </div>

            <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3.5 space-y-1">
              <div className="text-[11px] text-[var(--text-secondary)]">Google Ready</div>
              <div className="text-sm font-bold text-sky-300 tabular-nums">
                {typeof result.seo?.score === 'number' ? `${result.seo.score}%` : '—'}
              </div>
              <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                {typeof result.seo?.responseTimeMs === 'number'
                  ? `${result.seo.responseTimeMs} ms`
                  : 'No response time'}
              </div>
            </div>

            <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3.5 space-y-1 min-w-0">
              <div className="text-[11px] text-[var(--text-secondary)]">Host</div>
              <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                {detectHostHint(result.domain)}
              </div>
              <div className="text-[11px] text-[var(--text-muted)] truncate">
                {result.domain}
              </div>
            </div>
          </div>

          <div className="rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-3.5 py-2.5 text-xs text-[var(--text-primary)]">
            <span className="text-[var(--text-secondary)] font-medium mr-1.5">Title:</span>
            <span>{result.seo?.title || result.seoError || 'No title found'}</span>
          </div>

          <div className="text-xs text-[var(--text-secondary)] flex flex-wrap gap-x-4 gap-y-1 px-0.5">
            <span>
              robots.txt:{' '}
              <strong className={hasRobots ? 'text-emerald-300' : 'text-[var(--accent-gold)]'}>
                {hasRobots ? 'Found' : 'Missing'}
              </strong>
            </span>
            <span>
              sitemap.xml:{' '}
              <strong className={hasSitemap ? 'text-emerald-300' : 'text-[var(--accent-gold)]'}>
                {hasSitemap ? 'Found' : 'Missing'}
              </strong>
            </span>
            <span>
              Mobile:{' '}
              <strong className={hasViewport ? 'text-emerald-300' : 'text-[var(--accent-gold)]'}>
                {hasViewport ? 'Ready' : 'Missing'}
              </strong>
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { label: 'Website Live & Reachable', pass: isWebsiteLive },
              { label: 'Crawlable (No noindex Block)', pass: isCrawlable },
              { label: 'Meta Description', pass: hasMetaDesc },
              { label: 'Mobile Viewport Tag', pass: hasViewport },
              { label: 'robots.txt File', pass: hasRobots },
              { label: 'sitemap.xml File', pass: hasSitemap },
            ].map((item) => (
              <span
                key={item.label}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium ${
                  item.pass
                    ? 'bg-emerald-950/35 border-emerald-700/50 text-emerald-200'
                    : 'bg-amber-950/30 border-amber-700/45 text-amber-200'
                }`}
              >
                {item.pass ? (
                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                ) : (
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                )}
                {item.label}
              </span>
            ))}
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            {openSiteHref && (
              <a
                href={openSiteHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-gold)]/60"
              >
                Open Site <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            <a
              href={googleSearchHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--bg-elevated)] border border-[var(--accent-gold)]/45 text-xs font-medium text-[var(--accent-gold)] hover:bg-[var(--accent-gold-soft)]"
            >
              <Search className="w-3.5 h-3.5" />
              Check on Google <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <a
              href={searchConsoleHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-gold)]/60"
            >
              Google Search Console <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          <label className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)] pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={confirmedOnGoogle}
              onChange={(e) => setConfirmedOnGoogle(e.target.checked)}
              className="mt-0.5 accent-[#eab308] w-4 h-4 rounded shrink-0"
            />
            <span>
              I checked &ldquo;site:{result.domain}&rdquo; on Google Search / Search Console and confirm its status.
            </span>
          </label>

          <div className="flex flex-wrap gap-2.5 pt-1">
            <GoldButton
              type="button"
              onClick={handleAcceptDetails}
              className="text-xs min-h-[38px] px-3.5 py-2"
            >
              <ShieldCheck className="w-4 h-4" />
              {result.detailsAccepted ? 'All Details Accepted ✓' : 'Accept All Details'}
            </GoldButton>
            <SubtleButton
              type="button"
              onClick={handleAcceptGoogleActive}
              disabled={!confirmedOnGoogle}
              className="text-xs min-h-[38px] px-3.5 py-2"
            >
              <Check className="w-4 h-4" />
              {result.googleAccepted ? 'Google Search Accepted ✓' : 'Accept Google Search Active'}
            </SubtleButton>
          </div>
        </div>
      )}

      {/* Checked Websites List with Delete button per entry */}
      {history.length > 0 && (
        <div className="space-y-2 pt-3 border-t border-[var(--border-subtle)]">
          <div className="text-xs font-semibold text-[var(--text-secondary)]">
            Saved Checks ({history.length})
          </div>
          <div className="grid gap-2">
            {history.map((item) => {
              const live = Boolean(
                item.seo && (item.seo.statusCode ?? 0) >= 200 && (item.seo.statusCode ?? 0) < 400
              );
              return (
                <div
                  key={item.domain}
                  className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-3 py-2 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setResult(item);
                      setCheckUrl(item.normalizedUrl);
                      setConfirmedOnGoogle(Boolean(item.googleAccepted));
                    }}
                    className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer hover:text-[var(--accent-gold)]"
                  >
                    {live ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    )}
                    <span className="truncate font-medium text-[var(--text-primary)]">
                      {item.domain}
                    </span>
                    {item.googleAccepted && (
                      <span className="text-[10px] text-emerald-300 shrink-0">Google ✓</span>
                    )}
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="hidden sm:inline text-[var(--text-muted)]">
                      {item.checkedAt}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteHistoryItem(item.domain)}
                      aria-label={`Delete ${item.domain}`}
                      className="p-1.5 rounded-md border border-rose-500/35 bg-rose-950/30 text-rose-200 hover:bg-rose-900/50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Panel>
  );
}
