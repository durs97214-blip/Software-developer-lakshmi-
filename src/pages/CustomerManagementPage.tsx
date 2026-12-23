import { useState, useRef } from 'react';
import {
  Plus,
  Mail,
  Activity,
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
  ShieldCheck,
  Download,
  Users,
} from 'lucide-react';
import { GoldButton, SubtleButton, FieldLabel, NoticeBanner, inputCls } from '../components/ui';
import {
  createCustomer,
  updateCustomer,
  createEmailLog,
  deleteOwnedDoc,
} from '../lib/firestoreService';
import { getGmailConnection } from '../lib/firebase';
import { sendGmailMessage } from '../lib/gmailService';
import { downloadProjectZip } from '../lib/zipExport';
import type { CustomerRecord, Project, ServerHealth, NavId } from '../types';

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

interface CustomerLiveCheck {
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
const HIDE_SYNC_CARD_KEY = 'lakshmi_customer_hide_sync_card';

function loadHistory(): CustomerLiveCheck[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveHistory(items: CustomerLiveCheck[]) {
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

export function CustomerManagementPage({
  uid,
  customers,
  projects,
  health,
  adminEmail,
  onNavigate,
  onReload,
}: {
  uid: string;
  customers: CustomerRecord[];
  projects: Project[];
  health: ServerHealth | null;
  adminEmail?: string;
  onNavigate: (id: NavId) => void;
  onReload: () => Promise<void>;
}) {
  const formRef = useRef<HTMLDivElement>(null);

  // Add Customer Project form toggle & fields
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [projectId, setProjectId] = useState('');
  const [projectDetails, setProjectDetails] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<CustomerRecord['paymentStatus']>('unpaid');
  const [deliveryStatus, setDeliveryStatus] = useState<CustomerRecord['deliveryStatus']>('queued');
  const [paymentVerified, setPaymentVerified] = useState(false);
  const [utrRef, setUtrRef] = useState('');
  const [saving, setSaving] = useState(false);

  // Live checker state
  const [checkUrl, setCheckUrl] = useState('');
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<CustomerLiveCheck | null>(null);
  const [history, setHistory] = useState<CustomerLiveCheck[]>(() => loadHistory());
  const [confirmedOnGoogle, setConfirmedOnGoogle] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Inline confirmation states (no window.alert/confirm)
  const [confirmHeaderDelete, setConfirmHeaderDelete] = useState(false);
  const [confirmCheckerDelete, setConfirmCheckerDelete] = useState(false);
  const [confirmResultDelete, setConfirmResultDelete] = useState(false);
  const [confirmSyncCardDelete, setConfirmSyncCardDelete] = useState(false);
  const [confirmFormDelete, setConfirmFormDelete] = useState(false);
  const [confirmEmptyDelete, setConfirmEmptyDelete] = useState(false);
  const [confirmDeleteAllRecords, setConfirmDeleteAllRecords] = useState(false);
  const [confirmDeleteCustomerId, setConfirmDeleteCustomerId] = useState<string | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const [hideSyncCard, setHideSyncCard] = useState<boolean>(() => {
    try {
      return localStorage.getItem(HIDE_SYNC_CARD_KEY) === '1';
    } catch {
      return false;
    }
  });

  // Explicit email confirmation bar when Gmail is connected in session
  const [pendingEmailSend, setPendingEmailSend] = useState<{
    recipientName: string;
    recipientEmail: string;
    phone: string;
    templateType: string;
    subject: string;
    details: string;
  } | null>(null);

  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  const persistHistory = (entry: CustomerLiveCheck) => {
    const next = [entry, ...history.filter((i) => i.domain !== entry.domain)].slice(0, 20);
    setHistory(next);
    saveHistory(next);
  };

  const openAddForm = (prefillUrl?: string) => {
    setShowForm(true);
    if (prefillUrl) setWebsiteUrl(prefillUrl);
    setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const clearFormFields = () => {
    setName('');
    setEmail('');
    setPhone('');
    setWebsiteUrl('');
    setProjectId('');
    setProjectDetails('');
    setPaymentStatus('unpaid');
    setDeliveryStatus('queued');
    setPaymentVerified(false);
    setUtrRef('');
    setConfirmFormDelete(false);
    setNotice({ type: 'info', message: 'Customer project form cleared.' });
  };

  const dispatchAutoEmail = async (payload: {
    recipientName: string;
    recipientEmail: string;
    phone: string;
    templateType: string;
    subject: string;
    details: string;
  }) => {
    const bodyText = [
      `Hello ${payload.recipientName},`,
      '',
      'Your request has been received.',
      '',
      `Update: ${payload.subject}`,
      payload.phone ? `Phone / WhatsApp: ${payload.phone}` : '',
      '',
      'Details:',
      payload.details || 'Software Developer Lakshmi will keep you updated on your website delivery.',
      '',
      adminEmail ? `Support Contact: ${adminEmail}` : '',
      '',
      'Warm regards,',
      'Software Developer Lakshmi',
    ]
      .filter((line) => line !== undefined)
      .join('\n');

    let status: 'sent' | 'failed' | 'not_configured' = 'not_configured';
    let provider = 'Not Connected';
    let errorMessage = '';

    if (getGmailConnection().accessToken) {
      const g = await sendGmailMessage({
        to: payload.recipientEmail,
        subject: payload.subject,
        text: bodyText,
        fromEmail: getGmailConnection().email || undefined,
      });
      status = g.ok ? 'sent' : g.needsReauth ? 'not_configured' : 'failed';
      provider = 'Gmail';
      errorMessage = g.error || '';
    } else if (health?.smtpConfigured) {
      try {
        const res = await fetch('/api/email/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: payload.recipientEmail,
            recipientName: payload.recipientName,
            subject: payload.subject,
            text: bodyText,
          }),
        });
        const data = await res.json().catch(() => ({}));
        status = data.ok ? 'sent' : data.configured === false ? 'not_configured' : 'failed';
        provider = data.provider || 'SMTP';
        errorMessage = data.ok ? '' : data.error || 'SMTP email failed.';
      } catch (err) {
        status = 'failed';
        provider = 'SMTP';
        errorMessage = err instanceof Error ? err.message : 'Network error sending email.';
      }
    } else {
      errorMessage =
        'Email provider not connected yet. Open Customer Email Dashboard to connect Gmail or configure SMTP.';
    }

    await createEmailLog(uid, {
      recipientName: payload.recipientName,
      recipientEmail: payload.recipientEmail,
      phone: payload.phone,
      orderRef: '',
      amount: '',
      templateType: payload.templateType,
      subject: payload.subject,
      details: payload.details,
      status,
      provider,
      errorMessage,
    });

    return { status, provider, errorMessage };
  };

  const handleAddCustomer = async () => {
    setNotice(null);
    const cleanName = name.trim();
    const cleanEmail = email.trim();
    if (!cleanName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setNotice({ type: 'error', message: 'Customer name and a valid email address are required.' });
      return;
    }

    if (paymentStatus === 'paid' && (!paymentVerified || !utrRef.trim())) {
      setNotice({
        type: 'error',
        message: 'Payment confirmation emails require checking "Payment Verified" and entering a transaction reference ID (UTR).',
      });
      return;
    }

    setSaving(true);
    try {
      const cleanNotes = [
        paymentStatus === 'paid' && utrRef.trim() ? `Payment Verified · UTR: ${utrRef.trim()}` : '',
        projectDetails.trim(),
      ]
        .filter(Boolean)
        .join('\n');

      await createCustomer(uid, {
        name: cleanName,
        email: cleanEmail,
        phone: phone.trim(),
        websiteUrl: websiteUrl.trim(),
        projectId,
        projectDetails: cleanNotes,
        paymentStatus,
        deliveryStatus,
        liveStatus: 'Unchecked',
        sslStatus: 'Unchecked',
        seoScore: 0,
        googleReady: false,
      });

      const emailPayload = {
        recipientName: cleanName,
        recipientEmail: cleanEmail,
        phone: phone.trim(),
        templateType: paymentStatus === 'paid' ? 'payment' : 'booking',
        subject:
          paymentStatus === 'paid'
            ? `Payment Received & Verified — ${cleanName}`
            : `Website Project Booking Confirmed — ${cleanName}`,
        details: [
          websiteUrl.trim() ? `Website URL: ${websiteUrl.trim()}` : '',
          `Delivery Stage: ${deliveryStatus.replace('_', ' ')}`,
          cleanNotes,
        ]
          .filter(Boolean)
          .join('\n'),
      };

      // Per Workspace API policy: require explicit confirmation before sending via Gmail
      if (getGmailConnection().accessToken) {
        setPendingEmailSend(emailPayload);
        await onReload();
        setNotice({
          type: 'success',
          message: `Customer "${cleanName}" saved! Confirm below to send the automatic email via Gmail.`,
        });
      } else {
        const res = await dispatchAutoEmail(emailPayload);
        await onReload();
        setNotice({
          type: res.status === 'sent' ? 'success' : 'info',
          message:
            res.status === 'sent'
              ? `Customer "${cleanName}" saved and confirmation email sent via ${res.provider}.`
              : `Customer "${cleanName}" saved. ${res.errorMessage}`,
        });
      }

      setName('');
      setEmail('');
      setPhone('');
      setWebsiteUrl('');
      setProjectId('');
      setProjectDetails('');
      setPaymentStatus('unpaid');
      setDeliveryStatus('queued');
      setPaymentVerified(false);
      setUtrRef('');
      setShowForm(false);
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Failed to save customer project.' });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmPendingGmail = async () => {
    if (!pendingEmailSend) return;
    setSaving(true);
    try {
      const res = await dispatchAutoEmail(pendingEmailSend);
      await onReload();
      setNotice({
        type: res.status === 'sent' ? 'success' : 'error',
        message:
          res.status === 'sent'
            ? `Confirmation email sent via Gmail to ${pendingEmailSend.recipientEmail}.`
            : res.errorMessage,
      });
      setPendingEmailSend(null);
    } finally {
      setSaving(false);
    }
  };

  const runLiveCheck = async (rawInput: string, customerToUpdate?: CustomerRecord) => {
    setNotice(null);
    const trimmed = rawInput.trim();
    const hostname = extractCleanHostname(trimmed);
    if (!trimmed || !hostname || !hostname.includes('.')) {
      setNotice({
        type: 'error',
        message: 'Enter a valid live website domain or URL (for example, clientdomain.com or https://example.com).',
      });
      return;
    }

    const normalizedUrl = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    setCheckUrl(trimmed);
    setChecking(true);
    if (customerToUpdate) setBusyId(customerToUpdate.id);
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
      const entry: CustomerLiveCheck = {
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
      persistHistory(entry);

      if (customerToUpdate) {
        const liveStatus = entry.seo ? `HTTP ${entry.seo.statusCode}` : 'Unreachable';
        const sslStatus = entry.ssl ? (entry.ssl.valid ? 'SSL Valid' : 'Invalid / Missing') : 'Check failed';
        const seoScore = entry.seo ? Number(entry.seo.score || 0) : 0;
        const googleReady = Boolean(entry.seo && entry.ssl?.valid && entry.seo.mobileFriendly && seoScore >= 65);
        await updateCustomer(customerToUpdate.id, { liveStatus, sslStatus, seoScore, googleReady });
        await onReload();
        setNotice({ type: 'success', message: `Updated live check, SSL, and SEO details for ${customerToUpdate.name}.` });
      }
    } finally {
      setChecking(false);
      setBusyId(null);
    }
  };

  const handleClearChecks = () => {
    setHistory([]);
    saveHistory([]);
    setResult(null);
    setCheckUrl('');
    setConfirmedOnGoogle(false);
    setConfirmCheckerDelete(false);
    setConfirmResultDelete(false);
    setNotice({ type: 'info', message: 'Cleared website checker URL and saved check records.' });
  };

  const handleDeleteCustomer = async (id: string) => {
    setDeletingBusy(true);
    try {
      await deleteOwnedDoc('customers', id);
      await onReload();
      setConfirmDeleteCustomerId(null);
      setNotice({ type: 'success', message: 'Customer delivery record deleted.' });
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Failed to delete customer.' });
    } finally {
      setDeletingBusy(false);
    }
  };

  const handleDeleteAllCustomers = async () => {
    if (customers.length === 0) {
      setConfirmHeaderDelete(false);
      setConfirmEmptyDelete(false);
      setConfirmDeleteAllRecords(false);
      setCheckUrl('');
      setResult(null);
      setHistory([]);
      saveHistory([]);
      setNotice({ type: 'info', message: 'Cleared draft inputs and saved website checks.' });
      return;
    }
    setDeletingBusy(true);
    try {
      await Promise.all(customers.map((c) => deleteOwnedDoc('customers', c.id)));
      await onReload();
      setConfirmHeaderDelete(false);
      setConfirmEmptyDelete(false);
      setConfirmDeleteAllRecords(false);
      setNotice({ type: 'success', message: `Deleted ${customers.length} customer delivery record(s).` });
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Failed to delete customer records.' });
    } finally {
      setDeletingBusy(false);
    }
  };

  const isWebsiteLive = Boolean(
    result?.seo && (result.seo.statusCode ?? 0) >= 200 && (result.seo.statusCode ?? 0) < 400
  );
  const isCrawlable = Boolean(result?.seo && !/noindex/i.test(result.seo.robotsMeta || ''));
  const hasRobots = Boolean(result?.seo?.robotsTxtFound);
  const hasSitemap = Boolean(result?.seo?.sitemapFound);
  const hasViewport = Boolean(result?.seo?.mobileFriendly);

  return (
    <div className="space-y-5 max-w-5xl">
      {/* Header Section matching screenshot */}
      <div className="space-y-4">
        <div className="space-y-2 max-w-2xl">
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.12] text-[var(--text-primary)]">
            Customer Website Delivery
          </h1>
          <p className="text-sm sm:text-base leading-relaxed text-[var(--text-secondary)]">
            Track client details, verify whether each customer website is live, inspect all SSL &amp; SEO details, and confirm Google Search readiness.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('emails')}
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] hover:border-[#eab308]/60 hover:text-[#fde047] cursor-pointer transition-colors"
          >
            <Mail className="w-4 h-4 text-[#fde047]" />
            Customer Email Dashboard
          </button>

          <GoldButton onClick={() => openAddForm()} className="px-4 py-2.5 text-sm font-semibold">
            <Plus className="w-4 h-4" />
            Add Customer Project
          </GoldButton>

          {confirmHeaderDelete ? (
            <div className="inline-flex items-center gap-2 rounded-lg border border-rose-500/50 bg-rose-950/60 px-3 py-2 text-xs">
              <span className="text-rose-200">
                {customers.length > 0 ? `Delete all ${customers.length} records?` : 'Clear checks & draft?'}
              </span>
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => void handleDeleteAllCustomers()}
                className="rounded bg-rose-600 px-2.5 py-1 font-medium text-white hover:bg-rose-500 disabled:opacity-60 cursor-pointer"
              >
                {deletingBusy ? 'Deleting...' : 'Accept Delete'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmHeaderDelete(false)}
                className="rounded border border-[var(--border-subtle)] px-2.5 py-1 text-[var(--text-secondary)] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmHeaderDelete(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/45 bg-rose-950/40 px-4 py-2.5 text-sm font-medium text-rose-300 hover:bg-rose-900/50 cursor-pointer transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
          )}
        </div>
      </div>

      {notice && <NoticeBanner type={notice.type} message={notice.message} onClose={() => setNotice(null)} />}

      {/* Explicit Gmail Send Confirmation Banner (Workspace API Policy) */}
      {pendingEmailSend && (
        <div className="rounded-xl border border-[#eab308]/60 bg-[#2a1545]/90 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-sm text-[var(--text-primary)]">
            <ShieldCheck className="w-5 h-5 text-[#fde047] shrink-0 mt-0.5" />
            <div>
              <p className="font-medium">Confirm sending email through Gmail</p>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Send <span className="text-[#fde047]">{pendingEmailSend.subject}</span> to{' '}
                <span className="font-medium text-white">{pendingEmailSend.recipientEmail}</span>?
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <GoldButton onClick={() => void handleConfirmPendingGmail()} disabled={saving}>
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
              Confirm &amp; Send
            </GoldButton>
            <button
              type="button"
              onClick={() => setPendingEmailSend(null)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs text-[var(--text-secondary)] hover:text-white cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Blue-accented Live Website Active & Google Search Checker card matching screenshot */}
      <div className="rounded-2xl border border-sky-500/35 bg-gradient-to-br from-[#0e2036] via-[#131932] to-[#1a1030] p-5 sm:p-6 space-y-4 shadow-[0_12px_36px_rgba(0,0,0,0.28)]">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-sky-400">
            <Activity className="w-4 h-4 shrink-0" />
            <span>Live Website Active &amp; Google Search Checker</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-semibold text-white leading-snug">
            Check If Any Customer Website Is Live &amp; Google Search Ready
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl">
            Real live check of HTTP reachability, SSL certificate, SEO tags, robots.txt, sitemap.xml, and Google Search readiness — with manual Google verification &amp; accept controls.
          </p>
        </div>

        <div className="space-y-2.5">
          <div className="relative">
            <input
              type="url"
              value={checkUrl}
              onChange={(e) => setCheckUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void runLiveCheck(checkUrl);
              }}
              placeholder="https://clientdomain.com or example.com"
              className="w-full rounded-xl border border-slate-500/45 bg-[#1a122a]/90 px-4 py-3 pr-10 text-sm text-white placeholder:text-slate-400 focus:border-sky-400 focus:outline-none"
            />
            {checkUrl && (
              <button
                type="button"
                onClick={() => setCheckUrl('')}
                aria-label="Clear URL input"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              disabled={checking}
              onClick={() => void runLiveCheck(checkUrl)}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-sky-400 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-sky-300 disabled:opacity-60 cursor-pointer transition-colors"
            >
              {checking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              {checking ? 'Checking Website & Google…' : 'Check Website & Google'}
            </button>

            {confirmCheckerDelete ? (
              <div className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-500/50 bg-rose-950/70 px-3 py-2.5 text-xs shrink-0">
                <span className="text-rose-200">Clear checks?</span>
                <button
                  type="button"
                  onClick={handleClearChecks}
                  className="rounded bg-rose-600 px-2.5 py-1 font-medium text-white hover:bg-rose-500 cursor-pointer"
                >
                  Accept Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmCheckerDelete(false)}
                  className="rounded border border-slate-500/50 px-2.5 py-1 text-slate-200 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmCheckerDelete(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-950/45 px-5 py-3 text-sm font-semibold text-rose-200 hover:bg-rose-900/60 cursor-pointer transition-colors shrink-0"
              >
                <Trash2 className="w-4 h-4" />
                Delete
              </button>
            )}
          </div>
        </div>

        {/* Live Check Result Details */}
        {result && (
          <div className="space-y-3 pt-3 border-t border-slate-600/40">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-300">
                Checked <strong className="text-white">{result.domain}</strong> at {result.checkedAt}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void runLiveCheck(result.normalizedUrl)}
                  disabled={checking}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-500/40 bg-slate-900/50 px-2.5 py-1 text-slate-200 hover:text-sky-300 cursor-pointer"
                >
                  <RotateCw className="w-3 h-3" />
                  Re-check
                </button>
                {confirmResultDelete ? (
                  <div className="inline-flex items-center gap-1.5 rounded-md border border-rose-500/50 bg-rose-950/70 px-2 py-1">
                    <button
                      type="button"
                      onClick={() => {
                        const next = history.filter((i) => i.domain !== result.domain);
                        setHistory(next);
                        saveHistory(next);
                        setResult(null);
                        setConfirmResultDelete(false);
                      }}
                      className="rounded bg-rose-600 px-2 py-0.5 text-white font-medium cursor-pointer"
                    >
                      Accept Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResultDelete(false)}
                      className="rounded border border-slate-500/40 px-2 py-0.5 text-slate-200 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmResultDelete(true)}
                    className="inline-flex items-center gap-1 rounded-md border border-rose-500/45 bg-rose-950/40 px-2.5 py-1 text-rose-200 hover:bg-rose-900/55 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    Delete
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className={`rounded-xl border p-3 ${isWebsiteLive ? 'border-emerald-500/45 bg-emerald-950/35' : 'border-rose-500/45 bg-rose-950/35'}`}>
                <div className="text-[11px] text-slate-300">Website Status</div>
                <div className={`flex items-center gap-1.5 text-sm font-semibold mt-0.5 ${isWebsiteLive ? 'text-emerald-300' : 'text-rose-300'}`}>
                  {isWebsiteLive ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                  {isWebsiteLive ? 'Active' : 'Not Active'}
                </div>
                <div className="text-[11px] text-slate-400">
                  {result.seo ? `HTTP ${result.seo.statusCode}` : 'Unreachable'}
                </div>
              </div>
              <div className={`rounded-xl border p-3 ${result.ssl?.valid ? 'border-emerald-500/45 bg-emerald-950/35' : 'border-slate-600/40 bg-slate-900/50'}`}>
                <div className="text-[11px] text-slate-300">SSL / HTTPS</div>
                <div className={`text-sm font-semibold mt-0.5 ${result.ssl?.valid ? 'text-emerald-300' : 'text-amber-300'}`}>
                  {result.ssl?.valid ? 'Valid HTTPS' : 'Not Verified'}
                </div>
                <div className="text-[11px] text-slate-400 truncate">{result.ssl?.issuer || result.sslError || '—'}</div>
              </div>
              <div className="rounded-xl border border-slate-600/40 bg-slate-900/50 p-3">
                <div className="text-[11px] text-slate-300">SEO Score</div>
                <div className="text-sm font-bold text-sky-300 mt-0.5 tabular-nums">
                  {typeof result.seo?.score === 'number' ? `${result.seo.score}%` : '—'}
                </div>
                <div className="text-[11px] text-slate-400 tabular-nums">
                  {typeof result.seo?.responseTimeMs === 'number' ? `${result.seo.responseTimeMs} ms` : '—'}
                </div>
              </div>
              <div className="rounded-xl border border-slate-600/40 bg-slate-900/50 p-3">
                <div className="text-[11px] text-slate-300">Crawl Files</div>
                <div className="text-xs font-medium text-white mt-1 space-y-0.5">
                  <div>robots.txt: <span className={hasRobots ? 'text-emerald-300' : 'text-amber-300'}>{hasRobots ? 'Found' : 'Missing'}</span></div>
                  <div>sitemap.xml: <span className={hasSitemap ? 'text-emerald-300' : 'text-amber-300'}>{hasSitemap ? 'Found' : 'Missing'}</span></div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 text-[11px]">
              {[
                { label: 'Live & Reachable', pass: isWebsiteLive },
                { label: 'Crawlable (No noindex)', pass: isCrawlable },
                { label: 'Mobile Viewport', pass: hasViewport },
                { label: 'robots.txt', pass: hasRobots },
                { label: 'sitemap.xml', pass: hasSitemap },
              ].map((b) => (
                <span
                  key={b.label}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-medium ${
                    b.pass
                      ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
                      : 'border-amber-500/40 bg-amber-950/30 text-amber-200'
                  }`}
                >
                  {b.pass ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                  {b.label}
                </span>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
              <a
                href={result.normalizedUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-500/40 bg-slate-900/50 px-3 py-1.5 text-slate-200 hover:border-sky-400"
              >
                Open Site <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href={`https://www.google.com/search?q=${encodeURIComponent(`site:${result.domain}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-sky-400/50 bg-sky-950/40 px-3 py-1.5 text-sky-300 hover:bg-sky-900/50"
              >
                Check on Google <ExternalLink className="w-3 h-3" />
              </a>
              <button
                type="button"
                onClick={() => openAddForm(result.normalizedUrl)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#eab308]/50 bg-[#2a1545] px-3 py-1.5 text-[#fde047] hover:bg-[#3a1d5e] cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                Add as Customer
              </button>
            </div>

            <label className="flex items-start gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmedOnGoogle}
                onChange={(e) => setConfirmedOnGoogle(e.target.checked)}
                className="mt-0.5 accent-[#eab308] w-4 h-4 rounded shrink-0"
              />
              <span>
                I manually verified &ldquo;site:{result.domain}&rdquo; on Google Search / Search Console.
              </span>
            </label>

            <div className="flex flex-wrap gap-2">
              <GoldButton
                onClick={() => {
                  const updated = { ...result, detailsAccepted: true };
                  setResult(updated);
                  persistHistory(updated);
                  setNotice({ type: 'success', message: `Accepted verification details for ${result.domain}.` });
                }}
                className="text-xs px-3.5 py-2"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {result.detailsAccepted ? 'Details Accepted ✓' : 'Accept All Details'}
              </GoldButton>
              <SubtleButton
                disabled={!confirmedOnGoogle}
                onClick={() => {
                  const updated = { ...result, detailsAccepted: true, googleAccepted: true };
                  setResult(updated);
                  persistHistory(updated);
                  setNotice({ type: 'success', message: `Confirmed Google Search status for ${result.domain}.` });
                }}
                className="text-xs px-3.5 py-2"
              >
                <Check className="w-3.5 h-3.5" />
                {result.googleAccepted ? 'Google Search Accepted ✓' : 'Accept Google Search Active'}
              </SubtleButton>
            </div>
          </div>
        )}
      </div>

      {/* Automatic Customer Email Sync Notice Card matching screenshot */}
      {hideSyncCard ? (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => {
              setHideSyncCard(false);
              try {
                localStorage.removeItem(HIDE_SYNC_CARD_KEY);
              } catch {
                // ignore
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[#fde047] cursor-pointer"
          >
            <Mail className="w-3.5 h-3.5" />
            Show Email Sync Notice
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs sm:text-sm leading-relaxed text-[var(--text-secondary)]">
            <strong className="text-[var(--text-primary)]">Automatic Customer Email Sync:</strong>{' '}
            Saving a customer with a valid email automatically dispatches booking, status update, preview link, final delivery, or verified payment emails via your configured email provider. Payment confirmation emails are only sent when explicitly verified with a transaction reference ID.
          </p>

          {confirmSyncCardDelete ? (
            <div className="inline-flex items-center gap-2 rounded-lg border border-rose-500/50 bg-rose-950/60 px-3 py-1.5 text-xs shrink-0 self-start sm:self-center">
              <span className="text-rose-200">Remove card?</span>
              <button
                type="button"
                onClick={() => {
                  setHideSyncCard(true);
                  setConfirmSyncCardDelete(false);
                  try {
                    localStorage.setItem(HIDE_SYNC_CARD_KEY, '1');
                  } catch {
                    // ignore
                  }
                }}
                className="rounded bg-rose-600 px-2 py-0.5 font-medium text-white hover:bg-rose-500 cursor-pointer"
              >
                Accept Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmSyncCardDelete(false)}
                className="rounded border border-[var(--border-subtle)] px-2 py-0.5 text-[var(--text-secondary)] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmSyncCardDelete(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/45 bg-rose-950/40 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-900/50 cursor-pointer shrink-0 self-start sm:self-center"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </button>
          )}
        </div>
      )}

      {/* Expandable Add Customer Project Form */}
      {showForm && (
        <div ref={formRef} className="rounded-2xl border border-[#eab308]/45 bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">Add Customer Project</h2>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-white cursor-pointer"
              aria-label="Close form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <FieldLabel>Customer Name *</FieldLabel>
              <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ravi Enterprises" />
            </div>
            <div>
              <FieldLabel>Customer Email *</FieldLabel>
              <input type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="client@business.com" />
            </div>
            <div>
              <FieldLabel>Phone / WhatsApp</FieldLabel>
              <input className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" />
            </div>
            <div>
              <FieldLabel>Website URL</FieldLabel>
              <input className={inputCls} value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} placeholder="https://clientdomain.com" />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <FieldLabel>Linked Project (ZIP Export)</FieldLabel>
              <select className={inputCls} value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                <option value="">None</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel>Payment Status</FieldLabel>
              <select
                className={inputCls}
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as CustomerRecord['paymentStatus'])}
              >
                <option value="unpaid">Unpaid</option>
                <option value="partial">Partial</option>
                <option value="paid">Paid</option>
              </select>
            </div>
            <div>
              <FieldLabel>Delivery Status</FieldLabel>
              <select
                className={inputCls}
                value={deliveryStatus}
                onChange={(e) => setDeliveryStatus(e.target.value as CustomerRecord['deliveryStatus'])}
              >
                <option value="queued">Queued</option>
                <option value="in_progress">In Progress</option>
                <option value="review">Review</option>
                <option value="delivered">Delivered</option>
              </select>
            </div>
          </div>

          {paymentStatus === 'paid' && (
            <div className="grid sm:grid-cols-2 gap-3 rounded-xl border border-amber-500/35 bg-amber-950/20 p-3.5">
              <div>
                <FieldLabel>UTR / Transaction Reference ID *</FieldLabel>
                <input
                  className={`${inputCls} font-mono`}
                  value={utrRef}
                  onChange={(e) => setUtrRef(e.target.value)}
                  placeholder="e.g., 435612987654"
                />
              </div>
              <div className="flex items-end">
                <label className="inline-flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer pb-2.5">
                  <input
                    type="checkbox"
                    checked={paymentVerified}
                    onChange={(e) => setPaymentVerified(e.target.checked)}
                    className="accent-[#eab308] w-4 h-4"
                  />
                  <span>Payment genuinely verified in bank/UPI</span>
                </label>
              </div>
            </div>
          )}

          <div>
            <FieldLabel>Project Scope / Delivery Notes</FieldLabel>
            <textarea
              rows={3}
              className={inputCls}
              value={projectDetails}
              onChange={(e) => setProjectDetails(e.target.value)}
              placeholder="Pages, deliverables, preview link notes..."
            />
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <GoldButton onClick={() => void handleAddCustomer()} disabled={saving} className="flex-1 py-2.5">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Save Customer Project
            </GoldButton>

            {confirmFormDelete ? (
              <div className="inline-flex items-center justify-center gap-2 rounded-lg border border-rose-500/50 bg-rose-950/60 px-3 py-2 text-xs shrink-0">
                <span className="text-rose-200">Clear form?</span>
                <button
                  type="button"
                  onClick={clearFormFields}
                  className="rounded bg-rose-600 px-2.5 py-1 font-medium text-white hover:bg-rose-500 cursor-pointer"
                >
                  Accept Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmFormDelete(false)}
                  className="rounded border border-[var(--border-subtle)] px-2.5 py-1 text-[var(--text-secondary)] hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmFormDelete(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/45 bg-rose-950/40 px-4 py-2.5 text-sm font-medium text-rose-300 hover:bg-rose-900/50 cursor-pointer shrink-0"
              >
                <Trash2 className="w-4 h-4" />
                Delete
              </button>
            )}
          </div>
        </div>
      )}

      {/* Customer Delivery Records Empty State or List matching screenshot */}
      {customers.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-12 text-center space-y-4">
          <Users className="w-10 h-10 mx-auto text-[#a855f7]/80" />
          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">
              No customer delivery records yet
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed text-[var(--text-secondary)]">
              Add your first client to check whether their website is active, verify Google Search status, track manual payment records, and deliver ZIP files.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <GoldButton onClick={() => openAddForm()} className="px-5 py-2.5 text-sm font-semibold">
              Add First Customer
            </GoldButton>

            {confirmEmptyDelete ? (
              <div className="inline-flex items-center gap-2 rounded-lg border border-rose-500/50 bg-rose-950/60 px-3 py-2 text-xs">
                <span className="text-rose-200">Clear checks &amp; draft?</span>
                <button
                  type="button"
                  onClick={() => void handleDeleteAllCustomers()}
                  className="rounded bg-rose-600 px-2.5 py-1 font-medium text-white hover:bg-rose-500 cursor-pointer"
                >
                  Accept Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmEmptyDelete(false)}
                  className="rounded border border-[var(--border-subtle)] px-2.5 py-1 text-[var(--text-secondary)] hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmEmptyDelete(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/45 bg-rose-950/40 px-4 py-2.5 text-sm font-medium text-rose-300 hover:bg-rose-900/50 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                Delete
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">
              Customer Delivery Records ({customers.length})
            </h2>

            {confirmDeleteAllRecords ? (
              <div className="inline-flex items-center gap-2 rounded-lg border border-rose-500/50 bg-rose-950/60 px-3 py-1.5 text-xs">
                <span className="text-rose-200">Delete all {customers.length} records?</span>
                <button
                  type="button"
                  disabled={deletingBusy}
                  onClick={() => void handleDeleteAllCustomers()}
                  className="rounded bg-rose-600 px-2.5 py-1 font-medium text-white hover:bg-rose-500 cursor-pointer"
                >
                  {deletingBusy ? 'Deleting...' : 'Accept Delete'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteAllRecords(false)}
                  className="rounded border border-[var(--border-subtle)] px-2.5 py-1 text-[var(--text-secondary)] hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteAllRecords(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/45 bg-rose-950/40 px-3.5 py-2 text-xs font-medium text-rose-300 hover:bg-rose-900/50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete All
              </button>
            )}
          </div>

          <div className="grid gap-3">
            {customers.map((c) => {
              const linked = projects.find((p) => p.id === c.projectId);
              return (
                <div
                  key={c.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <div className="font-semibold text-[var(--text-primary)]">{c.name}</div>
                      <div className="text-xs text-[var(--text-secondary)]">
                        {c.email}
                        {c.phone ? ` · ${c.phone}` : ''}
                      </div>
                      {c.websiteUrl && (
                        <div className="text-xs text-sky-300 truncate">{c.websiteUrl}</div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[var(--text-secondary)]">
                        {c.liveStatus || 'Unchecked'}
                      </span>
                      <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[var(--text-secondary)]">
                        {c.sslStatus || 'Unchecked'}
                      </span>
                      <span
                        className={`rounded border px-2 py-0.5 font-medium ${
                          c.googleReady
                            ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]'
                        }`}
                      >
                        SEO {c.seoScore ?? 0}% · {c.googleReady ? 'Search Ready' : 'Review'}
                      </span>
                    </div>
                  </div>

                  {c.projectDetails && (
                    <p className="text-xs text-[var(--text-secondary)] whitespace-pre-wrap">{c.projectDetails}</p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <select
                      value={c.paymentStatus}
                      onChange={async (e) => {
                        await updateCustomer(c.id, {
                          paymentStatus: e.target.value as CustomerRecord['paymentStatus'],
                        });
                        await onReload();
                      }}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                    >
                      <option value="unpaid">Payment: Unpaid</option>
                      <option value="partial">Payment: Partial</option>
                      <option value="paid">Payment: Paid</option>
                    </select>

                    <select
                      value={c.deliveryStatus}
                      onChange={async (e) => {
                        await updateCustomer(c.id, {
                          deliveryStatus: e.target.value as CustomerRecord['deliveryStatus'],
                        });
                        await onReload();
                      }}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                    >
                      <option value="queued">Delivery: Queued</option>
                      <option value="in_progress">Delivery: In Progress</option>
                      <option value="review">Delivery: Review</option>
                      <option value="delivered">Delivery: Delivered</option>
                    </select>

                    <button
                      type="button"
                      disabled={busyId === c.id || !c.websiteUrl}
                      onClick={() => void runLiveCheck(c.websiteUrl || '', c)}
                      className="inline-flex items-center gap-1 rounded-lg border border-sky-400/45 bg-sky-950/35 px-3 py-1.5 text-xs font-medium text-sky-300 hover:bg-sky-900/50 disabled:opacity-45 cursor-pointer"
                    >
                      {busyId === c.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Search className="w-3 h-3" />}
                      Check Live
                    </button>

                    {linked && (
                      <button
                        type="button"
                        onClick={() => downloadProjectZip(linked)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#eab308]/45 bg-[#2a1545] px-3 py-1.5 text-xs font-medium text-[#fde047] hover:bg-[#3a1d5e] cursor-pointer"
                      >
                        <Download className="w-3 h-3" />
                        ZIP
                      </button>
                    )}

                    {confirmDeleteCustomerId === c.id ? (
                      <div className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-950/60 px-2.5 py-1 text-xs">
                        <span className="text-rose-200">Delete?</span>
                        <button
                          type="button"
                          disabled={deletingBusy}
                          onClick={() => void handleDeleteCustomer(c.id)}
                          className="rounded bg-rose-600 px-2 py-0.5 font-medium text-white hover:bg-rose-500 cursor-pointer"
                        >
                          Accept Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCustomerId(null)}
                          className="rounded border border-[var(--border-subtle)] px-2 py-0.5 text-[var(--text-secondary)] hover:text-white cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteCustomerId(c.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/45 bg-rose-950/40 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-900/50 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
