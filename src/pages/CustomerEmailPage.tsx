import { useState, useEffect, useMemo } from 'react';
import {
  Send,
  Clock,
  Settings,
  Mail,
  Bell,
  RotateCw,
  Trash2,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
} from 'lucide-react';
import { GoldButton, FieldLabel, NoticeBanner, inputCls } from '../components/ui';
import { createEmailLog, updateEmailLogStatus, deleteOwnedDoc } from '../lib/firestoreService';
import {
  connectGmailForSending,
  getGmailConnection,
  clearGmailConnection,
  formatTimestamp,
} from '../lib/firebase';
import { sendGmailMessage } from '../lib/gmailService';
import type { EmailLog, ServerHealth } from '../types';

type TabId = 'intake' | 'logs' | 'settings';
type LogFilter = 'all' | 'sent' | 'failed' | 'not_configured';

interface TriggerOption {
  id: string;
  label: string;
  subject: string;
  description: string;
}

const TRIGGERS: TriggerOption[] = [
  {
    id: 'registration',
    label: 'Customer Registration',
    subject: 'Welcome — Your Registration Is Confirmed',
    description: 'Welcome confirmation when a new customer registers.',
  },
  {
    id: 'order',
    label: 'Order Submission (Order Confirmation)',
    subject: 'Order Confirmation — Software Developer Lakshmi',
    description: 'Instant order receipt with reference number and amount.',
  },
  {
    id: 'payment',
    label: 'Payment Verification',
    subject: 'Payment Received & Verified',
    description: 'Confirmed payment receipt (requires verified check + UTR reference).',
  },
  {
    id: 'booking',
    label: 'Website Booking',
    subject: 'Website Project Booking Confirmed',
    description: 'Confirms a new website build or consultation booking.',
  },
  {
    id: 'status_update',
    label: 'Status Update',
    subject: 'Project Status Update',
    description: 'Notifies customer when project progress changes.',
  },
  {
    id: 'preview',
    label: 'Preview Link Delivery',
    subject: 'Preview Your Website Draft',
    description: 'Shares draft preview link for client review and feedback.',
  },
  {
    id: 'delivery',
    label: 'Final Delivery',
    subject: 'Your Website Project Is Ready for Final Delivery',
    description: 'Final handover notification with launch details.',
  },
  {
    id: 'enquiry',
    label: 'Enquiry',
    subject: 'We Received Your Enquiry — Software Developer Lakshmi',
    description: 'Auto-acknowledges new business enquiries.',
  },
  {
    id: 'support',
    label: 'Support Request',
    subject: 'Support Request Received',
    description: 'Confirms customer support ticket with reference number.',
  },
];

const DEFAULT_ENABLED_TRIGGERS: Record<string, boolean> = Object.fromEntries(
  TRIGGERS.map((t) => [t.id, true])
);

const SETTINGS_STORAGE_KEY = 'lakshmi_email_automation_settings_v1';

interface AutomationSettings {
  autoEnabled: boolean;
  sendAdminAlert: boolean;
  adminEmail: string;
  enabledTriggers: Record<string, boolean>;
}

function generateOrderRef(): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const rand = String(Math.floor(1000 + Math.random() * 9000));
  return `ORD-${yy}${mm}${dd}-${rand}`;
}

function GoogleIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

interface PendingDispatch {
  logIdToRetry?: string;
  recipientName: string;
  recipientEmail: string;
  phone: string;
  orderRef: string;
  amount: string;
  templateType: string;
  subject: string;
  details: string;
  utrRef?: string;
}

export function CustomerEmailPage({
  uid,
  adminEmail: defaultAdminEmail,
  emailLogs,
  health,
  onReload,
}: {
  uid: string;
  adminEmail?: string;
  emailLogs: EmailLog[];
  health: ServerHealth | null;
  onReload: () => Promise<void>;
}) {
  const [activeTab, setActiveTab] = useState<TabId>('intake');
  const [logFilter, setLogFilter] = useState<LogFilter>('all');

  // In-memory Gmail connection state mirrored to React
  const [gmailEmail, setGmailEmail] = useState<string | null>(() => getGmailConnection().email);
  const [gmailConnected, setGmailConnected] = useState<boolean>(() => Boolean(getGmailConnection().accessToken));
  const [connectingGmail, setConnectingGmail] = useState(false);

  // Automation settings (non-secret preferences persisted in localStorage)
  const [settings, setSettings] = useState<AutomationSettings>(() => {
    try {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AutomationSettings>;
        return {
          autoEnabled: parsed.autoEnabled !== false,
          sendAdminAlert: parsed.sendAdminAlert !== false,
          adminEmail: (parsed.adminEmail || defaultAdminEmail || '').trim(),
          enabledTriggers: { ...DEFAULT_ENABLED_TRIGGERS, ...(parsed.enabledTriggers || {}) },
        };
      }
    } catch {
      // Ignore malformed localStorage
    }
    return {
      autoEnabled: true,
      sendAdminAlert: true,
      adminEmail: (defaultAdminEmail || '').trim(),
      enabledTriggers: { ...DEFAULT_ENABLED_TRIGGERS },
    };
  });

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  useEffect(() => {
    if (!settings.adminEmail && defaultAdminEmail) {
      setSettings((prev) => ({ ...prev, adminEmail: defaultAdminEmail }));
    }
  }, [defaultAdminEmail, settings.adminEmail]);

  // Intake form state
  const [templateType, setTemplateType] = useState<string>('order');
  const [custName, setCustName] = useState('');
  const [custEmail, setCustEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [orderRef, setOrderRef] = useState<string>(() => generateOrderRef());
  const [amount, setAmount] = useState('4999');
  const [utrRef, setUtrRef] = useState('');
  const [paymentVerified, setPaymentVerified] = useState(false);
  const [details, setDetails] = useState('');

  // Action & inline confirmation states (no window.alert/confirm)
  const [sending, setSending] = useState(false);
  const [pendingSend, setPendingSend] = useState<PendingDispatch | null>(null);
  const [confirmClearForm, setConfirmClearForm] = useState(false);
  const [confirmClearAllLogs, setConfirmClearAllLogs] = useState(false);
  const [confirmDeleteLogId, setConfirmDeleteLogId] = useState<string | null>(null);
  const [confirmResetSettings, setConfirmResetSettings] = useState(false);
  const [confirmDisconnectGmail, setConfirmDisconnectGmail] = useState(false);
  const [confirmGmailCardDelete, setConfirmGmailCardDelete] = useState(false);
  const [confirmSmtpDelete, setConfirmSmtpDelete] = useState(false);
  const [confirmDeleteGuide, setConfirmDeleteGuide] = useState(false);
  const [hideGuideCard, setHideGuideCard] = useState<boolean>(() => {
    try {
      return localStorage.getItem('lakshmi_email_hide_guide') === '1';
    } catch {
      return false;
    }
  });
  const [deletingBusy, setDeletingBusy] = useState(false);

  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  const selectedTrigger = TRIGGERS.find((t) => t.id === templateType) || TRIGGERS[1];
  const effectiveAdminEmail = settings.adminEmail.trim() || defaultAdminEmail || '';

  const stats = useMemo(() => {
    let accepted = 0;
    let failed = 0;
    let blocked = 0;
    for (const log of emailLogs) {
      if (log.status === 'sent') accepted += 1;
      else if (log.status === 'failed') failed += 1;
      else blocked += 1;
    }
    return { accepted, failed, blocked };
  }, [emailLogs]);

  const filteredLogs = useMemo(() => {
    if (logFilter === 'all') return emailLogs;
    return emailLogs.filter((l) => l.status === logFilter);
  }, [emailLogs, logFilter]);

  const providerLabel = gmailConnected
    ? `Connected (Gmail)`
    : health?.smtpConfigured
    ? `Connected (SMTP)`
    : 'Not Connected Yet';

  const handleConnectGmail = async () => {
    setConnectingGmail(true);
    setNotice(null);
    try {
      const res = await connectGmailForSending();
      setGmailConnected(true);
      setGmailEmail(res.email);
      setNotice({
        type: 'success',
        message: `Gmail connected${res.email ? ` (${res.email})` : ''}. Customer confirmations and admin alerts can now be dispatched through Gmail.`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in was cancelled or blocked.';
      setNotice({ type: 'error', message: msg });
    } finally {
      setConnectingGmail(false);
    }
  };

  const handleDisconnectGmail = () => {
    clearGmailConnection();
    setGmailConnected(false);
    setGmailEmail(null);
    setConfirmDisconnectGmail(false);
    setPendingSend(null);
    setNotice({ type: 'info', message: 'Gmail disconnected from this session.' });
  };

  const resetForm = () => {
    setCustName('');
    setCustEmail('');
    setPhone('');
    setOrderRef(generateOrderRef());
    setAmount('');
    setUtrRef('');
    setPaymentVerified(false);
    setDetails('');
    setPendingSend(null);
    setConfirmClearForm(false);
    setNotice({ type: 'info', message: 'Form cleared and a new reference number was generated.' });
  };

  const sendViaProvider = async (args: {
    to: string;
    recipientName: string;
    subject: string;
    text: string;
  }): Promise<{ ok: boolean; status: EmailLog['status']; provider: string; error: string }> => {
    if (getGmailConnection().accessToken) {
      const g = await sendGmailMessage({
        to: args.to,
        subject: args.subject,
        text: args.text,
        fromEmail: gmailEmail || undefined,
      });
      if (g.needsReauth) {
        setGmailConnected(false);
        setGmailEmail(null);
      }
      return {
        ok: g.ok,
        status: g.ok ? 'sent' : g.needsReauth ? 'not_configured' : 'failed',
        provider: 'Gmail',
        error: g.error || '',
      };
    }

    if (health?.smtpConfigured) {
      try {
        const res = await fetch('/api/email/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: args.to,
            recipientName: args.recipientName,
            subject: args.subject,
            text: args.text,
          }),
        });
        const data = await res.json().catch(() => ({}));
        return {
          ok: Boolean(data.ok),
          status: data.ok ? 'sent' : data.configured === false ? 'not_configured' : 'failed',
          provider: data.provider || 'SMTP',
          error: data.ok ? '' : data.error || 'Email send failed.',
        };
      } catch (err) {
        return {
          ok: false,
          status: 'failed',
          provider: 'SMTP',
          error: err instanceof Error ? err.message : 'Network error sending email via SMTP.',
        };
      }
    }

    return {
      ok: false,
      status: 'not_configured',
      provider: 'Not Connected',
      error:
        'No email provider is connected yet. Click "Sign in with Google (Gmail)" or configure SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS in Settings > Secrets.',
    };
  };

  const executeDispatch = async (p: PendingDispatch) => {
    setSending(true);
    setPendingSend(null);
    setNotice(null);

    const triggerMeta = TRIGGERS.find((t) => t.id === p.templateType) || selectedTrigger;
    const todayStr = new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

    const formattedDetails = [
      p.utrRef ? `UTR / Payment Reference: ${p.utrRef} (Verified)` : '',
      p.details,
    ]
      .filter(Boolean)
      .join('\n');

    const customerBody = [
      `Hello ${p.recipientName},`,
      '',
      'Your request has been received.',
      '',
      `Action: ${triggerMeta.label}`,
      `Date: ${todayStr}`,
      p.orderRef ? `Order / Reference Number: ${p.orderRef}` : '',
      p.amount ? `Amount: ₹${p.amount.replace(/^₹\s*/, '')}` : '',
      p.phone ? `Phone / WhatsApp: ${p.phone}` : '',
      '',
      'Details:',
      formattedDetails || 'Thank you for choosing Software Developer Lakshmi.',
      '',
      effectiveAdminEmail ? `Support Contact: ${effectiveAdminEmail}` : '',
      '',
      'Warm regards,',
      'Software Developer Lakshmi',
    ]
      .filter((line) => line !== undefined)
      .join('\n');

    try {
      // Check automation toggle
      const isTriggerEnabled = settings.autoEnabled && settings.enabledTriggers[p.templateType] !== false;
      if (!isTriggerEnabled && !p.logIdToRetry) {
        await createEmailLog(uid, {
          recipientName: p.recipientName,
          recipientEmail: p.recipientEmail,
          phone: p.phone,
          orderRef: p.orderRef,
          amount: p.amount,
          templateType: p.templateType,
          subject: p.subject,
          details: formattedDetails,
          status: 'not_configured',
          provider: 'Automation Paused',
          errorMessage: `Skipped because ${settings.autoEnabled ? `"${triggerMeta.label}" trigger` : 'Auto Customer Emails'} is turned OFF.`,
        });
        await onReload();
        setNotice({
          type: 'info',
          message: `Your request has been received and logged (${p.orderRef || 'no ref'}). Automatic email sending was skipped because automation is OFF.`,
        });
        return;
      }

      // Send customer confirmation
      const custRes = await sendViaProvider({
        to: p.recipientEmail,
        recipientName: p.recipientName,
        subject: p.subject,
        text: customerBody,
      });

      if (p.logIdToRetry) {
        await updateEmailLogStatus(p.logIdToRetry, custRes.status, custRes.provider, custRes.error);
      } else {
        await createEmailLog(uid, {
          recipientName: p.recipientName,
          recipientEmail: p.recipientEmail,
          phone: p.phone,
          orderRef: p.orderRef,
          amount: p.amount,
          templateType: p.templateType,
          subject: p.subject,
          details: formattedDetails,
          status: custRes.status,
          provider: custRes.provider,
          errorMessage: custRes.error,
        });
      }

      // Also dispatch admin alert copy if enabled and a valid admin email exists and customer send succeeded (or provider is connected)
      let adminStatusNote = '';
      if (
        !p.logIdToRetry &&
        settings.sendAdminAlert &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(effectiveAdminEmail) &&
        effectiveAdminEmail.toLowerCase() !== p.recipientEmail.toLowerCase() &&
        custRes.ok
      ) {
        const adminSubject = `[Admin Alert] ${triggerMeta.label}${p.orderRef ? ` · ${p.orderRef}` : ''}`;
        const adminBody = [
          `New customer action received: ${triggerMeta.label}`,
          '',
          `Customer: ${p.recipientName}`,
          `Email: ${p.recipientEmail}`,
          p.phone ? `Phone / WhatsApp: ${p.phone}` : '',
          p.orderRef ? `Reference: ${p.orderRef}` : '',
          p.amount ? `Amount: ₹${p.amount.replace(/^₹\s*/, '')}` : '',
          `Customer Confirmation Status: ${custRes.status} via ${custRes.provider}`,
          '',
          'Details:',
          formattedDetails || 'No extra details provided.',
        ]
          .filter(Boolean)
          .join('\n');

        const admRes = await sendViaProvider({
          to: effectiveAdminEmail,
          recipientName: 'Admin',
          subject: adminSubject,
          text: adminBody,
        });

        await createEmailLog(uid, {
          recipientName: 'Admin Alert',
          recipientEmail: effectiveAdminEmail,
          phone: p.phone,
          orderRef: p.orderRef,
          amount: p.amount,
          templateType: 'admin_alert',
          subject: adminSubject,
          details: formattedDetails,
          status: admRes.status,
          provider: admRes.provider,
          errorMessage: admRes.error,
        });

        adminStatusNote = admRes.ok
          ? ` Admin alert sent to ${effectiveAdminEmail}.`
          : ` Admin alert could not be sent: ${admRes.error}`;
      }

      await onReload();

      if (custRes.ok) {
        setNotice({
          type: 'success',
          message: `Your request has been received. Confirmation email accepted by ${custRes.provider} for ${p.recipientEmail}.${adminStatusNote}`,
        });
        if (!p.logIdToRetry) {
          setCustName('');
          setCustEmail('');
          setPhone('');
          setOrderRef(generateOrderRef());
          setAmount('');
          setUtrRef('');
          setPaymentVerified(false);
          setDetails('');
        }
      } else {
        setNotice({
          type: custRes.status === 'not_configured' ? 'info' : 'error',
          message: `Your request has been received and logged. ${custRes.error}`,
        });
      }
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unexpected error dispatching email.',
      });
    } finally {
      setSending(false);
    }
  };

  const requestFormDispatch = () => {
    setNotice(null);
    const cleanName = custName.trim();
    const cleanEmail = custEmail.trim();
    const cleanRef = orderRef.trim();
    const cleanUtr = utrRef.trim();

    if (!cleanName) {
      setNotice({ type: 'error', message: 'Please enter a Customer Name.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setNotice({ type: 'error', message: 'Invalid email address. Please enter a valid customer email.' });
      return;
    }
    if (templateType === 'payment' && (!paymentVerified || !cleanUtr)) {
      setNotice({
        type: 'error',
        message: 'Safety Guard: Payment Verification emails require checking "Payment Verified" and entering the UTR / Transaction Reference.',
      });
      return;
    }

    // Duplicate confirmation guard
    if (cleanRef) {
      const duplicate = emailLogs.find(
        (l) =>
          l.status === 'sent' &&
          l.templateType === templateType &&
          (l.orderRef || '').toLowerCase() === cleanRef.toLowerCase() &&
          l.recipientEmail.toLowerCase() === cleanEmail.toLowerCase()
      );
      if (duplicate) {
        setNotice({
          type: 'error',
          message: `Safety Guard: A confirmation for "${selectedTrigger.label}" (${cleanRef}) was already sent to ${cleanEmail}. Generate a new reference number to send another.`,
        });
        return;
      }
    }

    const payload: PendingDispatch = {
      recipientName: cleanName,
      recipientEmail: cleanEmail,
      phone: phone.trim(),
      orderRef: cleanRef,
      amount: amount.trim(),
      templateType,
      subject: `${selectedTrigger.subject}${cleanRef ? ` (${cleanRef})` : ''}`,
      details: details.trim(),
      utrRef: templateType === 'payment' ? cleanUtr : undefined,
    };

    // Per Workspace API policy: require explicit confirmation before sending via user's Gmail
    if (gmailConnected && settings.autoEnabled && settings.enabledTriggers[templateType] !== false) {
      setPendingSend(payload);
      return;
    }

    void executeDispatch(payload);
  };

  const requestRetryDispatch = (log: EmailLog) => {
    const payload: PendingDispatch = {
      logIdToRetry: log.id,
      recipientName: log.recipientName,
      recipientEmail: log.recipientEmail,
      phone: log.phone || '',
      orderRef: log.orderRef || '',
      amount: log.amount || '',
      templateType: log.templateType,
      subject: log.subject,
      details: log.details || '',
    };

    if (gmailConnected) {
      setPendingSend(payload);
      setActiveTab('intake');
      return;
    }

    void executeDispatch(payload);
  };

  const handleDeleteLog = async (id: string) => {
    setDeletingBusy(true);
    try {
      await deleteOwnedDoc('emailLogs', id);
      await onReload();
      setConfirmDeleteLogId(null);
      setNotice({ type: 'success', message: 'Email delivery log deleted.' });
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Failed to delete log.' });
    } finally {
      setDeletingBusy(false);
    }
  };

  const handleClearAllLogs = async () => {
    if (emailLogs.length === 0) {
      setConfirmClearAllLogs(false);
      setNotice({ type: 'info', message: 'No email delivery logs to delete.' });
      return;
    }
    setDeletingBusy(true);
    try {
      await Promise.all(emailLogs.map((l) => deleteOwnedDoc('emailLogs', l.id)));
      await onReload();
      setConfirmClearAllLogs(false);
      setNotice({ type: 'success', message: `Deleted ${emailLogs.length} email delivery log(s).` });
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Failed to clear logs.' });
    } finally {
      setDeletingBusy(false);
    }
  };

  const handleResetSettings = () => {
    const fresh: AutomationSettings = {
      autoEnabled: true,
      sendAdminAlert: true,
      adminEmail: defaultAdminEmail || '',
      enabledTriggers: { ...DEFAULT_ENABLED_TRIGGERS },
    };
    setSettings(fresh);
    setConfirmResetSettings(false);
    setNotice({ type: 'info', message: 'Automation settings reset to defaults.' });
  };

  return (
    <div className="space-y-5 max-w-5xl">
      {/* Hero Banner Card matching screenshot */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-7 space-y-5 shadow-[0_12px_40px_rgba(0,0,0,0.3)]">
        {/* Status Chips */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSettings((prev) => ({ ...prev, autoEnabled: !prev.autoEnabled }))}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
              settings.autoEnabled
                ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300 hover:bg-emerald-900/50'
                : 'border-rose-500/40 bg-rose-950/50 text-rose-300 hover:bg-rose-900/50'
            }`}
          >
            Auto Customer Emails: {settings.autoEnabled ? 'ON' : 'OFF'}
          </button>

          <span
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium ${
              gmailConnected || health?.smtpConfigured
                ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
            }`}
          >
            {providerLabel}
            {gmailConnected && gmailEmail ? ` · ${gmailEmail}` : ''}
          </span>
        </div>

        {/* Title & Subtitle */}
        <div className="space-y-2.5 max-w-3xl">
          <h1 className="font-display text-2xl sm:text-4xl font-semibold tracking-tight leading-tight text-[var(--text-primary)]">
            Automatic Customer Email Acceptance System
          </h1>
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            Automatically confirm customer registrations, orders, verified payments, website bookings, status updates, preview links, deliveries, enquiries, and support requests — with real provider delivery confirmation and safe retry.
          </p>
        </div>

        {/* Primary Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleConnectGmail}
            disabled={connectingGmail}
            className="inline-flex items-center gap-2.5 rounded-lg bg-white px-4 py-2.5 text-sm font-medium text-[#1f1f1f] shadow-sm hover:bg-neutral-100 disabled:opacity-60 cursor-pointer transition-colors"
          >
            {connectingGmail ? <Loader2 className="w-4 h-4 animate-spin text-neutral-700" /> : <GoogleIcon />}
            {gmailConnected ? 'Reconnect Google (Gmail)' : 'Sign in with Google (Gmail)'}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className="inline-flex items-center gap-2 rounded-lg border border-[#eab308]/55 bg-[#2a1545]/80 px-4 py-2.5 text-sm font-medium text-[#fde047] hover:bg-[#3a1d5e] cursor-pointer transition-colors"
          >
            <Settings className="w-4 h-4" />
            Email Settings
          </button>

          {confirmDisconnectGmail ? (
            <div className="inline-flex items-center gap-2 rounded-lg border border-rose-500/50 bg-rose-950/60 px-3 py-2 text-xs">
              <span className="text-rose-200">
                {gmailConnected ? 'Disconnect Gmail & clear draft?' : 'Clear draft & reset?'}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (gmailConnected) {
                    handleDisconnectGmail();
                  } else {
                    setConfirmDisconnectGmail(false);
                  }
                  resetForm();
                }}
                className="rounded bg-rose-600 px-2.5 py-1 font-medium text-white hover:bg-rose-500 cursor-pointer"
              >
                Accept Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDisconnectGmail(false)}
                className="rounded border border-[var(--border-subtle)] px-2.5 py-1 text-[var(--text-secondary)] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDisconnectGmail(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/45 bg-rose-950/40 px-4 py-2.5 text-sm font-medium text-rose-300 hover:bg-rose-900/50 cursor-pointer transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
          )}
        </div>

        {/* 2x2 / 4-col KPI Summary Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 p-4 flex flex-col justify-between min-h-[96px]">
            <span className="text-xs text-[var(--text-secondary)]">Accepted by Provider</span>
            <span className="text-2xl sm:text-3xl font-bold text-emerald-400 tabular-nums mt-2">
              {stats.accepted}
            </span>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 p-4 flex flex-col justify-between min-h-[96px]">
            <span className="text-xs text-[var(--text-secondary)]">Failed / Retryable</span>
            <span className="text-2xl sm:text-3xl font-bold text-[#fde047] tabular-nums mt-2">
              {stats.failed}
            </span>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 p-4 flex flex-col justify-between min-h-[96px]">
            <span className="text-xs text-[var(--text-secondary)]">Blocked / Skipped</span>
            <span className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tabular-nums mt-2">
              {stats.blocked}
            </span>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 p-4 flex flex-col justify-between min-h-[96px]">
            <span className="text-xs text-[var(--text-secondary)]">Admin Alerts</span>
            <span className="text-sm sm:text-base font-bold text-[#fde047] truncate mt-2" title={effectiveAdminEmail}>
              {effectiveAdminEmail || 'Not set'}
            </span>
          </div>
        </div>
      </div>

      {/* Inline Global Notice Banner */}
      {notice && (
        <NoticeBanner type={notice.type} message={notice.message} onClose={() => setNotice(null)} />
      )}

      {/* Explicit Send Confirmation Bar (Workspace API Policy) */}
      {pendingSend && (
        <div className="rounded-xl border border-[#eab308]/60 bg-[#2a1545]/90 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-sm text-[var(--text-primary)]">
            <ShieldCheck className="w-5 h-5 text-[#fde047] shrink-0 mt-0.5" />
            <div>
              <p className="font-medium">Confirm sending email through Gmail</p>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Send <span className="text-[#fde047]">{pendingSend.subject}</span> to{' '}
                <span className="text-[var(--text-primary)] font-medium">{pendingSend.recipientEmail}</span>
                {!pendingSend.logIdToRetry &&
                settings.sendAdminAlert &&
                effectiveAdminEmail &&
                effectiveAdminEmail.toLowerCase() !== pendingSend.recipientEmail.toLowerCase()
                  ? ` and an admin alert to ${effectiveAdminEmail}`
                  : ''}
                ?
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <GoldButton onClick={() => void executeDispatch(pendingSend)} disabled={sending}>
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Confirm &amp; Send
            </GoldButton>
            <button
              type="button"
              onClick={() => setPendingSend(null)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-white cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('intake')}
          className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium cursor-pointer transition-colors ${
            activeTab === 'intake'
              ? 'border-[#eab308]/70 bg-[#2d1a3d] text-[#fde047]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Send className="w-4 h-4" />
          Customer Actions &amp; Auto-Confirm
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('logs')}
          className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium cursor-pointer transition-colors ${
            activeTab === 'logs'
              ? 'border-[#eab308]/70 bg-[#2d1a3d] text-[#fde047]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Clock className="w-4 h-4" />
          Email Delivery Logs ({emailLogs.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium cursor-pointer transition-colors ${
            activeTab === 'settings'
              ? 'border-[#eab308]/70 bg-[#2d1a3d] text-[#fde047]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Settings className="w-4 h-4" />
          Provider &amp; Automation Settings
        </button>
      </div>

      {/* TAB 1: Customer Actions & Auto-Confirm */}
      {activeTab === 'intake' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Mail className="w-5 h-5 text-[#fde047] shrink-0 mt-1" />
                <div>
                  <h2 className="text-lg sm:text-xl font-semibold text-[var(--text-primary)] leading-snug">
                    Customer Action Intake (Auto-Email Trigger)
                  </h2>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 leading-relaxed">
                    Submitting any customer action immediately records the request, shows &ldquo;Your request has been received.&rdquo;, and automatically dispatches both the customer confirmation and admin alert email.
                  </p>
                </div>
              </div>
              <span className="font-mono text-xs font-medium text-[#fde047] shrink-0 text-right leading-tight">
                {orderRef || 'AUTO-REF'}
              </span>
            </div>

            <div className="grid sm:grid-cols-2 gap-4 pt-2">
              <div className="sm:col-span-2">
                <FieldLabel>Customer Action / Automatic Trigger</FieldLabel>
                <select
                  className={inputCls}
                  value={templateType}
                  onChange={(e) => setTemplateType(e.target.value)}
                >
                  {TRIGGERS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <FieldLabel>Customer Name *</FieldLabel>
                <input
                  className={inputCls}
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  placeholder="e.g., Ravi Kumar"
                />
              </div>

              <div>
                <FieldLabel>Customer Email *</FieldLabel>
                <input
                  type="email"
                  className={inputCls}
                  value={custEmail}
                  onChange={(e) => setCustEmail(e.target.value)}
                  placeholder="customer@example.com"
                />
              </div>

              <div>
                <FieldLabel>Phone / WhatsApp</FieldLabel>
                <input
                  className={inputCls}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                />
              </div>

              <div>
                <FieldLabel>Order / Reference Number</FieldLabel>
                <div className="flex items-center gap-2">
                  <input
                    className={`${inputCls} font-mono`}
                    value={orderRef}
                    onChange={(e) => setOrderRef(e.target.value)}
                    placeholder="ORD-261219-3027"
                  />
                  <button
                    type="button"
                    onClick={() => setOrderRef(generateOrderRef())}
                    title="Generate new reference number"
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2.5 text-xs text-[var(--text-secondary)] hover:text-[#fde047] cursor-pointer shrink-0"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className={templateType === 'payment' ? '' : 'sm:col-span-2'}>
                <FieldLabel>Order / Payment Amount (₹)</FieldLabel>
                <input
                  className={inputCls}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="4999"
                />
              </div>

              {templateType === 'payment' && (
                <div>
                  <FieldLabel>UTR / Transaction Reference *</FieldLabel>
                  <input
                    className={`${inputCls} font-mono`}
                    value={utrRef}
                    onChange={(e) => setUtrRef(e.target.value)}
                    placeholder="e.g., 435612987654"
                  />
                </div>
              )}

              {templateType === 'payment' && (
                <div className="sm:col-span-2">
                  <label className="inline-flex items-center gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={paymentVerified}
                      onChange={(e) => setPaymentVerified(e.target.checked)}
                      className="accent-[#eab308] w-4 h-4"
                    />
                    <span>I confirm this payment has been genuinely verified in my bank/UPI statement.</span>
                  </label>
                </div>
              )}

              <div className="sm:col-span-2">
                <FieldLabel>Request / Order Details</FieldLabel>
                <textarea
                  rows={4}
                  className={inputCls}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="Enter order items, website booking scope, delivery notes, or enquiry details..."
                />
              </div>
            </div>

            {/* Submit + Always-Visible Delete Button */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
              <GoldButton
                onClick={requestFormDispatch}
                disabled={sending}
                className="flex-1 py-3 text-sm font-semibold"
              >
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                Submit Action &amp; Send Automatic Confirmation
              </GoldButton>

              {confirmClearForm ? (
                <div className="inline-flex items-center justify-center gap-2 rounded-lg border border-rose-500/50 bg-rose-950/60 px-3 py-2.5 text-xs shrink-0">
                  <span className="text-rose-200">Clear form?</span>
                  <button
                    type="button"
                    onClick={resetForm}
                    className="rounded bg-rose-600 px-2.5 py-1 font-medium text-white hover:bg-rose-500 cursor-pointer"
                  >
                    Accept Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearForm(false)}
                    className="rounded border border-[var(--border-subtle)] px-2.5 py-1 text-[var(--text-secondary)] hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearForm(true)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/45 bg-rose-950/40 px-4 py-3 text-sm font-medium text-rose-300 hover:bg-rose-900/50 cursor-pointer transition-colors shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete
                </button>
              )}
            </div>
          </div>

          {/* How Automatic Acceptance Works Card */}
          {hideGuideCard ? (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setHideGuideCard(false);
                  try {
                    localStorage.removeItem('lakshmi_email_hide_guide');
                  } catch {
                    // ignore
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[#fde047] cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5" />
                Show Guide
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <h3 className="flex items-center gap-2 text-lg font-semibold text-[#fde047]">
                  <Bell className="w-5 h-5 shrink-0" />
                  How Automatic Acceptance Works
                </h3>

                {confirmDeleteGuide ? (
                  <div className="inline-flex items-center gap-2 rounded-lg border border-rose-500/50 bg-rose-950/60 px-3 py-1.5 text-xs">
                    <span className="text-rose-200">Remove card?</span>
                    <button
                      type="button"
                      onClick={() => {
                        setHideGuideCard(true);
                        setConfirmDeleteGuide(false);
                        try {
                          localStorage.setItem('lakshmi_email_hide_guide', '1');
                        } catch {
                          // ignore
                        }
                        setNotice({ type: 'info', message: 'Guide card removed. Click "Show Guide" anytime to restore it.' });
                      }}
                      className="rounded bg-rose-600 px-2 py-0.5 font-medium text-white hover:bg-rose-500 cursor-pointer"
                    >
                      Accept Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteGuide(false)}
                      className="rounded border border-[var(--border-subtle)] px-2 py-0.5 text-[var(--text-secondary)] hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteGuide(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/45 bg-rose-950/40 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-900/50 cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                )}
              </div>
              <ul className="space-y-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                <li className="flex items-start gap-2">
                  <span className="text-[var(--text-primary)] mt-0.5">•</span>
                  <span>
                    <strong className="text-[var(--text-primary)]">Instant Customer Confirmation:</strong>{' '}
                    Shows <em className="text-[var(--text-primary)]">&ldquo;Your request has been received.&rdquo;</em> with order number, date, details, and support contact.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-[var(--text-primary)] mt-0.5">•</span>
                  <span>
                    <strong className="text-[var(--text-primary)]">Automatic Admin Alerts:</strong>{' '}
                    Notifies <span className="text-[var(--text-primary)]">{effectiveAdminEmail || 'your admin email'}</span> on new registrations, orders, enquiries, verified payments, and support requests.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-[var(--text-primary)] mt-0.5">•</span>
                  <span>
                    <strong className="text-[var(--text-primary)]">Built-In Safety Guards:</strong>{' '}
                    Invalid emails are rejected, payment emails require verification + UTR reference, and duplicate confirmations are blocked automatically.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-[var(--text-primary)] mt-0.5">•</span>
                  <span>
                    <strong className="text-[var(--text-primary)]">CRM Synced:</strong>{' '}
                    Updating a client in <strong className="text-[var(--text-primary)]">Customer Management</strong> stays alongside your delivery logs for complete client tracking!
                  </span>
                </li>
              </ul>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Email Delivery Logs */}
      {activeTab === 'logs' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                Email Delivery Logs ({emailLogs.length})
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Honest delivery records from Gmail and SMTP — retry failed or skipped entries anytime.
              </p>
            </div>

            {confirmClearAllLogs ? (
              <div className="inline-flex items-center gap-2 rounded-lg border border-rose-500/50 bg-rose-950/60 px-3 py-2 text-xs">
                <span className="text-rose-200">Delete all {emailLogs.length} logs?</span>
                <button
                  type="button"
                  disabled={deletingBusy}
                  onClick={() => void handleClearAllLogs()}
                  className="rounded bg-rose-600 px-2.5 py-1 font-medium text-white hover:bg-rose-500 disabled:opacity-60 cursor-pointer"
                >
                  {deletingBusy ? 'Deleting...' : 'Accept Delete'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAllLogs(false)}
                  className="rounded border border-[var(--border-subtle)] px-2.5 py-1 text-[var(--text-secondary)] hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearAllLogs(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/45 bg-rose-950/40 px-3.5 py-2 text-xs font-medium text-rose-300 hover:bg-rose-900/50 cursor-pointer transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete All
              </button>
            )}
          </div>

          {/* Filter Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: `All (${emailLogs.length})` },
                { id: 'sent', label: `Accepted (${stats.accepted})` },
                { id: 'failed', label: `Failed (${stats.failed})` },
                { id: 'not_configured', label: `Skipped (${stats.blocked})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setLogFilter(f.id)}
                className={`rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                  logFilter === f.id
                    ? 'border-[#eab308]/65 bg-[#2d1a3d] text-[#fde047]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredLogs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 py-10 px-4 text-center text-sm text-[var(--text-secondary)]">
              No email delivery logs match this filter yet.
            </div>
          ) : (
            <div className="space-y-3 max-h-[560px] overflow-y-auto pr-1">
              {filteredLogs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-semibold text-[var(--text-primary)]">{log.subject}</div>
                      <div className="text-[var(--text-secondary)]">
                        {log.recipientName} &lt;{log.recipientEmail}&gt;
                        {log.orderRef ? ` · ${log.orderRef}` : ''}
                        {log.amount ? ` · ₹${log.amount.replace(/^₹\s*/, '')}` : ''}
                      </div>
                      <div className="text-[var(--text-muted)]">
                        Provider: {log.provider || '—'} · {formatTimestamp(log.createdAt)}
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium shrink-0 ${
                        log.status === 'sent'
                          ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300'
                          : log.status === 'failed'
                          ? 'border-rose-500/40 bg-rose-950/50 text-rose-300'
                          : 'border-amber-500/40 bg-amber-950/40 text-amber-300'
                      }`}
                    >
                      {log.status === 'sent' ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : (
                        <AlertTriangle className="w-3 h-3" />
                      )}
                      {log.status === 'not_configured' ? 'skipped / not connected' : log.status}
                    </span>
                  </div>

                  {log.details && (
                    <p className="text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed bg-[var(--bg-surface)]/60 rounded-lg p-2.5 border border-[var(--border-subtle)]">
                      {log.details}
                    </p>
                  )}

                  {log.errorMessage && (
                    <div className="text-rose-300 bg-rose-950/30 border border-rose-500/30 rounded-lg px-2.5 py-1.5">
                      {log.errorMessage}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    {log.status !== 'sent' && (
                      <button
                        type="button"
                        disabled={sending}
                        onClick={() => requestRetryDispatch(log)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#eab308]/45 bg-[#2a1545] px-2.5 py-1.5 text-xs font-medium text-[#fde047] hover:bg-[#3a1d5e] disabled:opacity-50 cursor-pointer"
                      >
                        <RotateCw className="w-3 h-3" />
                        Retry Send
                      </button>
                    )}

                    {confirmDeleteLogId === log.id ? (
                      <div className="inline-flex items-center gap-2 rounded-md border border-rose-500/50 bg-rose-950/60 px-2.5 py-1">
                        <span className="text-rose-200">Confirm?</span>
                        <button
                          type="button"
                          disabled={deletingBusy}
                          onClick={() => void handleDeleteLog(log.id)}
                          className="rounded bg-rose-600 px-2 py-0.5 font-medium text-white hover:bg-rose-500 cursor-pointer"
                        >
                          Accept Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteLogId(null)}
                          className="rounded border border-[var(--border-subtle)] px-2 py-0.5 text-[var(--text-secondary)] hover:text-white cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteLogId(log.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-950/40 px-2.5 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-900/50 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Provider & Automation Settings */}
      {activeTab === 'settings' && (
        <div className="space-y-5">
          {/* Provider Status Card */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">Email Delivery Providers</h2>
            <div className="grid md:grid-cols-2 gap-4">
              {/* Gmail Card */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-medium text-[var(--text-primary)] text-sm">
                    <GoogleIcon />
                    Gmail Direct Sending
                  </div>
                  <span
                    className={`text-xs font-medium ${
                      gmailConnected ? 'text-emerald-300' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {gmailConnected ? 'Connected' : 'Not Connected'}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {gmailConnected
                    ? `Active Gmail account: ${gmailEmail || 'connected'}. Access is held in memory only for this browser session.`
                    : 'Connect your Google account to send customer confirmation emails and admin alerts directly from your Gmail address.'}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleConnectGmail}
                    disabled={connectingGmail}
                    className="inline-flex items-center gap-2 rounded-lg bg-white px-3.5 py-2 text-xs font-medium text-[#1f1f1f] hover:bg-neutral-100 disabled:opacity-60 cursor-pointer"
                  >
                    {connectingGmail ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <GoogleIcon />}
                    {gmailConnected ? 'Reconnect Gmail' : 'Sign in with Google (Gmail)'}
                  </button>

                  {confirmGmailCardDelete ? (
                    <div className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-950/60 px-2.5 py-1.5 text-xs">
                      <span className="text-rose-200">Delete?</span>
                      <button
                        type="button"
                        onClick={() => {
                          handleDisconnectGmail();
                          setConfirmGmailCardDelete(false);
                        }}
                        className="rounded bg-rose-600 px-2 py-0.5 font-medium text-white hover:bg-rose-500 cursor-pointer"
                      >
                        Accept Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmGmailCardDelete(false)}
                        className="rounded border border-[var(--border-subtle)] px-2 py-0.5 text-[var(--text-secondary)] hover:text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmGmailCardDelete(true)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/45 bg-rose-950/40 px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-900/50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  )}
                </div>
              </div>

              {/* SMTP Card */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-medium text-[var(--text-primary)] text-sm">
                    <Mail className="w-4 h-4 text-[#fde047]" />
                    Server SMTP Fallback
                  </div>
                  <span
                    className={`text-xs font-medium ${
                      health?.smtpConfigured ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    {health?.smtpConfigured ? 'Connected' : 'Not Configured'}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {health?.smtpConfigured
                    ? `SMTP server configured${health.smtpFrom ? ` (${health.smtpFrom})` : ''}. Used automatically when Gmail is not connected in the current browser session.`
                    : 'Optional fallback: add SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS in Settings > Secrets to dispatch server-side emails without signing into Gmail.'}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {confirmSmtpDelete ? (
                    <div className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-950/60 px-2.5 py-1.5 text-xs">
                      <span className="text-rose-200">Reset preferences?</span>
                      <button
                        type="button"
                        onClick={() => {
                          handleResetSettings();
                          setConfirmSmtpDelete(false);
                        }}
                        className="rounded bg-rose-600 px-2 py-0.5 font-medium text-white hover:bg-rose-500 cursor-pointer"
                      >
                        Accept Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmSmtpDelete(false)}
                        className="rounded border border-[var(--border-subtle)] px-2 py-0.5 text-[var(--text-secondary)] hover:text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmSmtpDelete(true)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/45 bg-rose-950/40 px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-900/50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Automation Rules Card */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-[var(--text-primary)]">Automation Rules &amp; Alerts</h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Control which customer events trigger automatic emails and where admin alerts are delivered.
                </p>
              </div>

              {confirmResetSettings ? (
                <div className="inline-flex items-center gap-2 rounded-lg border border-rose-500/50 bg-rose-950/60 px-3 py-2 text-xs">
                  <span className="text-rose-200">Reset all settings?</span>
                  <button
                    type="button"
                    onClick={handleResetSettings}
                    className="rounded bg-rose-600 px-2.5 py-1 font-medium text-white hover:bg-rose-500 cursor-pointer"
                  >
                    Accept Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetSettings(false)}
                    className="rounded border border-[var(--border-subtle)] px-2.5 py-1 text-[var(--text-secondary)] hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmResetSettings(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/45 bg-rose-950/40 px-3.5 py-2 text-xs font-medium text-rose-300 hover:bg-rose-900/50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete / Reset
                </button>
              )}
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel>Admin Alerts Email</FieldLabel>
                <input
                  type="email"
                  className={inputCls}
                  value={settings.adminEmail}
                  onChange={(e) => setSettings((prev) => ({ ...prev, adminEmail: e.target.value }))}
                  placeholder={defaultAdminEmail || 'owner@domain.com'}
                />
              </div>

              <div className="flex flex-col justify-end gap-2">
                <label className="inline-flex items-center gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={settings.autoEnabled}
                    onChange={(e) => setSettings((prev) => ({ ...prev, autoEnabled: e.target.checked }))}
                    className="accent-[#eab308] w-4 h-4"
                  />
                  <span>Enable Automatic Customer Emails (Master Toggle)</span>
                </label>

                <label className="inline-flex items-center gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={settings.sendAdminAlert}
                    onChange={(e) => setSettings((prev) => ({ ...prev, sendAdminAlert: e.target.checked }))}
                    className="accent-[#eab308] w-4 h-4"
                  />
                  <span>Send Automatic Admin Alert Copy</span>
                </label>
              </div>
            </div>

            <div className="space-y-2">
              <FieldLabel>Enabled Trigger Events</FieldLabel>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {TRIGGERS.map((t) => {
                  const enabled = settings.enabledTriggers[t.id] !== false;
                  return (
                    <label
                      key={t.id}
                      className={`flex items-start gap-2.5 rounded-lg border p-3 text-xs cursor-pointer transition-colors ${
                        enabled
                          ? 'border-emerald-500/35 bg-emerald-950/20 text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={enabled}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            enabledTriggers: { ...prev.enabledTriggers, [t.id]: e.target.checked },
                          }))
                        }
                        className="accent-[#eab308] w-4 h-4 mt-0.5 shrink-0"
                      />
                      <span className="space-y-0.5">
                        <span className="block font-medium">{t.label}</span>
                        <span className="block text-[11px] opacity-80">{t.description}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
