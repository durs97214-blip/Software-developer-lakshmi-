import { useState } from 'react';
import { Save, LogOut, CheckCircle2, AlertCircle, Check, Mail, Trash2, ArrowRight, ShieldCheck, Download, Loader2 } from 'lucide-react';
import { PageHeader, Panel, GoldButton, SubtleButton, FieldLabel, NoticeBanner, inputCls } from '../components/ui';
import {
  saveUserProfile,
  listProjects,
  listCustomers,
  listProducts,
  listOrders,
  listAndroidApps,
  getGoogleBusiness,
} from '../lib/firestoreService';
import { downloadTextFile } from '../lib/zipExport';
import { connectGmailForSending, getGmailConnection } from '../lib/firebase';
import type { Language, NavId, ServerHealth, ThemeMode, UserProfile } from '../types';

const GMAIL_MODE_KEY = 'sdl_gmail_mode_accepted_v1';

function readGmailModeAccepted(): boolean {
  try {
    return localStorage.getItem(GMAIL_MODE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function SettingsLanguagePage({
  uid,
  userEmail,
  profile,
  isNewProfile,
  health,
  onSaved,
  onSignOut,
  onNavigate,
}: {
  uid: string;
  userEmail: string;
  profile: UserProfile;
  isNewProfile: boolean;
  health: ServerHealth | null;
  onSaved: (next: UserProfile) => void;
  onSignOut: () => void;
  onNavigate?: (id: NavId) => void;
}) {
  const [displayName, setDisplayName] = useState(profile.displayName || '');
  const [brandName, setBrandName] = useState(profile.brandName || 'Software Developer Lakshmi');
  const [logoUrl, setLogoUrl] = useState(profile.logoUrl || '');
  const [language, setLanguage] = useState<Language>(profile.language || 'en');
  const [theme, setTheme] = useState<ThemeMode>(profile.theme || 'plum');
  const [contactEmail, setContactEmail] = useState(profile.contactEmail || userEmail);
  const [contactPhone, setContactPhone] = useState(profile.contactPhone || '');
  const [whatsappNumber, setWhatsappNumber] = useState(profile.whatsappNumber || '');
  const [saving, setSaving] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [connectingGmail, setConnectingGmail] = useState(false);
  const [gmailConn, setGmailConn] = useState(() => getGmailConnection());
  const [gmailModeAccepted, setGmailModeAccepted] = useState<boolean>(() => readGmailModeAccepted());
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  const setAcceptedMode = (val: boolean) => {
    setGmailModeAccepted(val);
    try {
      if (val) localStorage.setItem(GMAIL_MODE_KEY, 'true');
      else localStorage.removeItem(GMAIL_MODE_KEY);
    } catch {
      // ignore storage errors
    }
  };

  const handleConnectGmail = async () => {
    setConnectingGmail(true);
    setNotice(null);
    try {
      const conn = await connectGmailForSending();
      setGmailConn(conn);
      setAcceptedMode(true);
      setNotice({ type: 'success', message: `Connected Gmail sending for ${conn.email}.` });
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Google Gmail sign-in cancelled or failed.',
      });
    } finally {
      setConnectingGmail(false);
    }
  };

  const handleSave = async () => {
    const trimmedLogo = logoUrl.trim();
    if (trimmedLogo && !/^https?:\/\//i.test(trimmedLogo)) {
      setNotice({
        type: 'error',
        message: 'Logo URL must start with https:// or http:// (leave empty if unused).',
      });
      return;
    }
    setSaving(true);
    setNotice(null);
    const next: UserProfile = {
      ownerId: uid,
      displayName: displayName.trim(),
      brandName: brandName.trim() || 'Software Developer Lakshmi',
      logoUrl: trimmedLogo,
      language,
      theme,
      contactEmail: contactEmail.trim(),
      contactPhone: contactPhone.trim(),
      whatsappNumber: whatsappNumber.trim(),
    };
    try {
      await saveUserProfile(uid, next, isNewProfile);
      onSaved(next);
      setNotice({ type: 'success', message: 'Settings saved securely to Firestore.' });
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Failed to save settings.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadBackup = async () => {
    setBackingUp(true);
    setNotice(null);
    try {
      const [projects, customers, products, orders, androidApps, googleBusiness] = await Promise.all([
        listProjects(uid),
        listCustomers(uid),
        listProducts(uid),
        listOrders(uid),
        listAndroidApps(uid),
        getGoogleBusiness(uid),
      ]);
      const backupPayload = {
        app: 'Software Developer Lakshmi',
        exportedAt: new Date().toISOString(),
        profile: {
          brandName: brandName.trim(),
          displayName: displayName.trim(),
          language,
          theme,
          contactEmail: contactEmail.trim(),
          contactPhone: contactPhone.trim(),
          whatsappNumber: whatsappNumber.trim(),
        },
        counts: {
          projects: projects.length,
          customers: customers.length,
          products: products.length,
          orders: orders.length,
          androidApps: androidApps.length,
          googleBusiness: googleBusiness ? 1 : 0,
        },
        projects,
        customers,
        products,
        orders,
        androidApps,
        googleBusiness,
      };
      const stamp = new Date().toISOString().split('T')[0];
      downloadTextFile(
        JSON.stringify(backupPayload, null, 2),
        `sdl-secure-backup-${stamp}.json`,
        'application/json;charset=utf-8'
      );
      setNotice({
        type: 'success',
        message: `Safe backup exported (${projects.length} websites, ${customers.length} customers, ${products.length} products). No secrets or login tokens included.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Could not export backup from Firestore.',
      });
    } finally {
      setBackingUp(false);
    }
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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings & Language"
        subtitle="Manage branding, English / Telugu language preferences, workspace color surface, and integration status."
        action={
          <>
            <GoldButton onClick={handleSave} disabled={saving}>
              <Save className="w-4 h-4" />
              {saving ? 'Saving…' : 'Save Settings'}
            </GoldButton>
            {renderDeleteBtn('header-reset', () => {
              setLogoUrl('');
              setContactPhone('');
              setWhatsappNumber('');
              setAcceptedMode(false);
              setNotice({ type: 'info', message: 'Cleared optional profile details and integration mode preference.' });
            })}
          </>
        }
      />

      {notice && <NoticeBanner type={notice.type} message={notice.message} onClose={() => setNotice(null)} />}

      <div className="grid xl:grid-cols-12 gap-5">
        <Panel className="xl:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">Brand &amp; Profile Settings</h2>
            {renderDeleteBtn('brand-reset', () => {
              setDisplayName('');
              setLogoUrl('');
              setContactPhone('');
              setWhatsappNumber('');
              setNotice({ type: 'info', message: 'Cleared optional brand & contact fields. Click Save Settings to apply.' });
            })}
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel>Display Name</FieldLabel>
              <input className={inputCls} value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Lakshmi" />
            </div>
            <div>
              <FieldLabel>Brand Name</FieldLabel>
              <input className={inputCls} value={brandName} onChange={(e) => setBrandName(e.target.value)} />
            </div>
          </div>
          <div>
            <FieldLabel>Logo Image URL (optional)</FieldLabel>
            <input className={inputCls} value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} placeholder="https://..." />
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <FieldLabel>Contact Email</FieldLabel>
              <input type="email" className={inputCls} value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} />
            </div>
            <div>
              <FieldLabel>Phone</FieldLabel>
              <input className={inputCls} value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} />
            </div>
            <div>
              <FieldLabel>WhatsApp Number</FieldLabel>
              <input className={inputCls} value={whatsappNumber} onChange={(e) => setWhatsappNumber(e.target.value)} placeholder="919876543210" />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 pt-2">
            <div>
              <FieldLabel>Interface Language</FieldLabel>
              <div className="flex gap-2">
                {(['en', 'te'] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setLanguage(l)}
                    className={`flex-1 py-2.5 rounded-lg border text-sm font-medium cursor-pointer ${
                      language === l
                        ? 'bg-[var(--accent-gold)] text-[var(--accent-gold-text)] border-[var(--accent-gold)]'
                        : 'bg-[var(--bg-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {l === 'en' ? 'English' : 'తెలుగు (Telugu)'}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <FieldLabel>Workspace Theme</FieldLabel>
              <div className="flex gap-2">
                {(['plum', 'obsidian', 'royal'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTheme(t)}
                    className={`flex-1 py-2.5 rounded-lg border text-xs font-medium capitalize cursor-pointer ${
                      theme === t
                        ? 'bg-[var(--accent-gold)] text-[var(--accent-gold-text)] border-[var(--accent-gold)]'
                        : 'bg-[var(--bg-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Panel>

        <div className="xl:col-span-5 space-y-5">
          <Panel className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">Server Integration Status</h2>
              {renderDeleteBtn('status-reset', () => {
                setAcceptedMode(false);
                setNotice({ type: 'info', message: 'Reset Gmail/Email mode acknowledgement.' });
              })}
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between p-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                <span>Firestore Database &amp; Auth</span>
                <span className="inline-flex items-center gap-1 text-emerald-300 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Connected
                </span>
              </div>

              <div className="flex items-center justify-between p-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                <span>Gemini AI Website Generator</span>
                {health?.geminiConfigured ? (
                  <span className="inline-flex items-center gap-1 text-emerald-300 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Configured
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
                    <AlertCircle className="w-3.5 h-3.5" /> Missing Secret
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between p-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                <span>Gmail OAuth Sending</span>
                {gmailConn.accessToken ? (
                  <span className="inline-flex items-center gap-1 text-emerald-300 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Connected
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-sky-300 font-medium">
                    <Mail className="w-3.5 h-3.5" /> Ready (Sign In)
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between p-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                <span>SMTP Email Service (Optional)</span>
                {health?.smtpConfigured ? (
                  <span className="inline-flex items-center gap-1 text-emerald-300 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Configured
                  </span>
                ) : gmailModeAccepted ? (
                  <span className="inline-flex items-center gap-1 text-emerald-300 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Using Gmail Mode
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
                    <AlertCircle className="w-3.5 h-3.5" /> Not Configured
                  </span>
                )}
              </div>
            </div>

            {!health?.smtpConfigured &&
              (gmailModeAccepted ? (
                <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/25 p-3.5 space-y-2.5 text-xs text-emerald-100">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
                      <Check className="w-4 h-4 shrink-0" />
                      Gmail OAuth Email Mode Accepted
                    </div>
                    <button
                      type="button"
                      onClick={() => setAcceptedMode(false)}
                      className="text-[11px] text-[var(--text-secondary)] hover:text-white underline cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>
                  <p className="leading-relaxed text-emerald-100/85">
                    Server SMTP is optional because Google Gmail OAuth sending is enabled. Connect Gmail in the Customer Email Dashboard to send real emails directly.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {!gmailConn.accessToken && (
                      <button
                        type="button"
                        disabled={connectingGmail}
                        onClick={() => void handleConnectGmail()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        {connectingGmail ? 'Connecting…' : 'Connect Gmail'}
                      </button>
                    )}
                    {onNavigate && (
                      <button
                        type="button"
                        onClick={() => onNavigate('emails')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/45 bg-emerald-950/40 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/50 cursor-pointer"
                      >
                        Open Email Dashboard <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-amber-500/35 bg-amber-950/20 p-3.5 space-y-2.5 text-xs text-amber-200">
                  <p className="leading-relaxed">
                    Optional server SMTP secrets (<span className="font-mono">SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS</span>) are not set. You can accept Gmail OAuth Mode below and send real emails using your Google account instead.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAcceptedMode(true);
                        setNotice({
                          type: 'success',
                          message: 'Accepted Gmail OAuth Email Mode as your email delivery provider.',
                        });
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Accept Gmail Email Mode
                    </button>
                    <button
                      type="button"
                      disabled={connectingGmail}
                      onClick={() => void handleConnectGmail()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#eab308]/60 bg-[#261742] px-3 py-1.5 text-xs font-semibold text-[#fde047] hover:bg-[#321e56] cursor-pointer disabled:opacity-50"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      {connectingGmail ? 'Connecting…' : 'Connect Gmail'}
                    </button>
                  </div>
                </div>
              ))}

            <p className="text-[11px] text-[var(--text-muted)]">
              All server credentials stay strictly in environment variables (Settings &gt; Secrets). They are never displayed or stored in browser storage.
            </p>
          </Panel>

          <Panel className="space-y-3.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <h2 className="text-base font-semibold text-[var(--text-primary)]">Account &amp; Data Security</h2>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Signed in with verified Google account <strong className="text-[var(--text-primary)]">{userEmail}</strong>.
            </p>
            <ul className="space-y-1.5 text-xs text-[var(--text-secondary)]">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Private cloud database access locked to your verified account</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Saved website URLs checked to allow only http/https links</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Template previews run inside isolated sandbox frames</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>API keys &amp; Gmail tokens never saved to browser storage</span>
              </li>
            </ul>
            <div className="flex flex-wrap gap-2 pt-1">
              <GoldButton onClick={() => void handleDownloadBackup()} disabled={backingUp} className="flex-1 min-w-[180px]">
                {backingUp ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                {backingUp ? 'Exporting Backup…' : 'Save Safe Backup (JSON)'}
              </GoldButton>
              <SubtleButton onClick={onSignOut} className="flex-1 min-w-[120px]">
                <LogOut className="w-4 h-4" />
                Sign Out
              </SubtleButton>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
