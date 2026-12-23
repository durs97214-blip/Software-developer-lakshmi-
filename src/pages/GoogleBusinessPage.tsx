import { useEffect, useState, useMemo, useRef } from 'react';
import {
  ExternalLink,
  Save,
  Trash2,
  Store,
  MapPin,
  Sparkles,
  BookOpen,
  Copy,
  Check,
  Plus,
  X,
  Clock,
  Tag,
  Image as ImageIcon,
  Upload,
  Video,
  Award,
  Navigation,
  Lock,
} from 'lucide-react';
import { GoldButton, FieldLabel, NoticeBanner, inputCls } from '../components/ui';
import { getGoogleBusiness, saveGoogleBusiness, deleteOwnedDoc } from '../lib/firestoreService';

type GbpTab = 'profile' | 'maps' | 'content' | 'verify';
type VerifyStatus = 'Not Started' | 'Submitted to Google' | 'Verification Pending' | 'Verified';

interface DayHours {
  day: string;
  open: boolean;
  from: string;
  to: string;
}

interface CatalogItem {
  id: string;
  name: string;
  price: string;
  desc: string;
}

interface PhotoNote {
  id: string;
  category: string;
  caption: string;
  dataUrl?: string;
}

interface GbpExtras {
  verifyStatus: VerifyStatus;
  secondaryCategories: string[];
  weeklyHours: DayHours[];
  attributes: string[];
  serviceAreas: string[];
  catalog: CatalogItem[];
  logoDataUrl: string;
  photos: PhotoNote[];
  videoNotes: string;
  verifyStepsDone: number[];
  draftPost: string;
  reviewReply: string;
}

const EXTRAS_KEY = 'lakshmi_gbp_extras_v1_';

const TIME_OPTIONS = [
  '6:00 AM', '7:00 AM', '8:00 AM', '8:30 AM', '9:00 AM', '9:30 AM', '10:00 AM', '10:30 AM',
  '11:00 AM', '12:00 PM', '1:00 PM', '2:00 PM', '4:00 PM', '5:00 PM', '6:00 PM', '7:00 PM',
  '7:30 PM', '8:00 PM', '8:30 PM', '9:00 PM', '9:30 PM', '10:00 PM', '10:30 PM', '11:00 PM',
];

const DEFAULT_HOURS: DayHours[] = [
  { day: 'Monday', open: true, from: '9:30 AM', to: '8:30 PM' },
  { day: 'Tuesday', open: true, from: '9:30 AM', to: '8:30 PM' },
  { day: 'Wednesday', open: true, from: '9:30 AM', to: '8:30 PM' },
  { day: 'Thursday', open: true, from: '9:30 AM', to: '8:30 PM' },
  { day: 'Friday', open: true, from: '9:30 AM', to: '8:30 PM' },
  { day: 'Saturday', open: true, from: '9:30 AM', to: '9:00 PM' },
  { day: 'Sunday', open: false, from: '10:00 AM', to: '6:00 PM' },
];

const ALL_ATTRIBUTES = [
  'Wheelchair Accessible Entrance',
  'Free Wi-Fi',
  'Women-Owned Business',
  'Online Appointments',
  'Same-Day / Home Delivery',
  'In-Store Pickup',
  'UPI / Google Pay / PhonePe Accepted',
  'Credit & Debit Cards Accepted',
  'Free Customer Parking',
  'Air-Conditioned Store',
  'On-Site Services Available',
  'Family-Friendly',
];

const VERIFY_CHECKLIST = [
  'Sign in to business.google.com with your business Google account',
  'Enter identical Business Name, Address, and Phone (NAP) as your website',
  'Select primary category and add relevant secondary categories',
  'Complete Google verification (video walk-through, phone, or postcard)',
  'Upload square logo (720×720px), storefront photo, and product catalog',
  'Publish your first update post and share your Google Review link with clients',
];

function defaultExtras(): GbpExtras {
  return {
    verifyStatus: 'Not Started',
    secondaryCategories: [],
    weeklyHours: DEFAULT_HOURS,
    attributes: [],
    serviceAreas: [],
    catalog: [],
    logoDataUrl: '',
    photos: [],
    videoNotes: '',
    verifyStepsDone: [],
    draftPost: '',
    reviewReply: '',
  };
}

function loadExtras(uid: string): GbpExtras {
  try {
    const raw = localStorage.getItem(EXTRAS_KEY + uid);
    if (!raw) return defaultExtras();
    const parsed = JSON.parse(raw) as Partial<GbpExtras>;
    return {
      ...defaultExtras(),
      ...parsed,
      weeklyHours: Array.isArray(parsed.weeklyHours) && parsed.weeklyHours.length === 7 ? parsed.weeklyHours : DEFAULT_HOURS,
    };
  } catch {
    return defaultExtras();
  }
}

function saveExtras(uid: string, next: GbpExtras) {
  try {
    localStorage.setItem(EXTRAS_KEY + uid, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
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
      <div className={`inline-flex items-center gap-2 rounded-lg border border-rose-500/50 bg-rose-950/60 px-3 py-1.5 text-xs shrink-0 ${className}`}>
        <span className="text-rose-200">{prompt}</span>
        <button
          type="button"
          disabled={busy}
          onClick={onAccept}
          className="rounded bg-rose-600 px-2 py-0.5 font-medium text-white hover:bg-rose-500 disabled:opacity-60 cursor-pointer"
        >
          {busy ? 'Deleting...' : 'Accept Delete'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded border border-[var(--border-subtle)] px-2 py-0.5 text-[var(--text-secondary)] hover:text-white cursor-pointer"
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
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/45 bg-rose-950/40 px-3.5 py-2 text-xs font-medium text-rose-300 hover:bg-rose-900/50 cursor-pointer transition-colors shrink-0 ${className}`}
    >
      <Trash2 className="w-3.5 h-3.5" />
      {label}
    </button>
  );
}

export function GoogleBusinessPage({ uid }: { uid: string }) {
  const logoInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<GbpTab>('profile');

  // Core Firestore fields
  const [businessName, setBusinessName] = useState('');
  const [category, setCategory] = useState('');
  const [phone, setPhone] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [mapsLink, setMapsLink] = useState('');

  // Extended local fields
  const [extras, setExtras] = useState<GbpExtras>(() => loadExtras(uid));
  const [secCatInput, setSecCatInput] = useState('');
  const [areaInput, setAreaInput] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemPrice, setItemPrice] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [photoCategory, setPhotoCategory] = useState('Exterior / Signage');
  const [photoCaption, setPhotoCaption] = useState('');

  const [saving, setSaving] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmSection, setConfirmSection] = useState<string | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  useEffect(() => {
    let active = true;
    getGoogleBusiness(uid)
      .then((doc) => {
        if (!active || !doc) return;
        setBusinessName(doc.businessName || '');
        setCategory(doc.category || '');
        setAddress(doc.address || '');
        setPhone(doc.phone || '');
        setWebsiteUrl(doc.websiteUrl || '');
        setDescription(doc.description || '');
        setMapsLink(doc.mapsLink || '');
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [uid]);

  const updateExtras = (patch: Partial<GbpExtras>) => {
    setExtras((prev) => {
      const next = { ...prev, ...patch };
      saveExtras(uid, next);
      return next;
    });
  };

  const readinessScore = useMemo(() => {
    const checks = [
      Boolean(businessName.trim()),
      Boolean(category.trim()),
      Boolean(phone.trim()),
      Boolean(websiteUrl.trim()),
      Boolean(address.trim()),
      description.trim().length >= 30,
      extras.weeklyHours.some((h) => h.open),
      extras.attributes.length > 0,
      extras.serviceAreas.length > 0,
      extras.catalog.length > 0,
      Boolean(extras.logoDataUrl),
      extras.photos.length > 0,
    ];
    const done = checks.filter(Boolean).length;
    return Math.round((done / checks.length) * 100);
  }, [businessName, category, phone, websiteUrl, address, description, extras]);

  const formatHoursSummary = () =>
    extras.weeklyHours
      .map((h) => `${h.day}: ${h.open ? `${h.from} – ${h.to}` : 'Closed'}`)
      .join('\n');

  const formatCatalogSummary = () =>
    extras.catalog
      .map((c) => `• ${c.name}${c.price ? ` (${c.price})` : ''}${c.desc ? ` — ${c.desc}` : ''}`)
      .join('\n');

  const copyText = (key: string, text: string) => {
    if (!text.trim()) {
      setNotice({ type: 'info', message: 'Nothing to copy yet.' });
      return;
    }
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleSave = async () => {
    if (!businessName.trim()) {
      setNotice({ type: 'error', message: 'Business name is required to save your profile.' });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      await saveGoogleBusiness(uid, {
        businessName: businessName.trim(),
        category: category.trim(),
        address: address.trim(),
        phone: phone.trim(),
        hours: formatHoursSummary().slice(0, 240),
        websiteUrl: websiteUrl.trim(),
        description: description.trim(),
        mapsLink: mapsLink.trim(),
      });
      saveExtras(uid, extras);
      setNotice({ type: 'success', message: 'Google Business Profile saved to Firestore.' });
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Save failed.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteFullProfile = async () => {
    setDeletingBusy(true);
    try {
      await deleteOwnedDoc('googleBusiness', uid).catch(() => {});
      setBusinessName('');
      setCategory('');
      setPhone('');
      setWebsiteUrl('');
      setAddress('');
      setDescription('');
      setMapsLink('');
      const fresh = defaultExtras();
      setExtras(fresh);
      try {
        localStorage.removeItem(EXTRAS_KEY + uid);
      } catch {
        // ignore
      }
      setConfirmSection(null);
      setNotice({ type: 'info', message: 'Google Business Profile cleared and deleted.' });
    } finally {
      setDeletingBusy(false);
    }
  };

  const handleLogoUpload = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setNotice({ type: 'error', message: 'Please choose a logo image under 2 MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateExtras({ logoDataUrl: reader.result });
        setNotice({ type: 'success', message: 'Business logo preview updated.' });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddPhoto = (file?: File) => {
    const cap = photoCaption.trim();
    if (!file && !cap) {
      setNotice({ type: 'error', message: 'Enter a photo caption or select an image file.' });
      return;
    }
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        setNotice({ type: 'error', message: 'Please select a photo under 2 MB.' });
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          updateExtras({
            photos: [
              ...extras.photos,
              { id: `ph_${Date.now()}`, category: photoCategory, caption: cap || file.name, dataUrl: reader.result },
            ],
          });
          setPhotoCaption('');
        }
      };
      reader.readAsDataURL(file);
      return;
    }
    updateExtras({
      photos: [...extras.photos, { id: `ph_${Date.now()}`, category: photoCategory, caption: cap }],
    });
    setPhotoCaption('');
  };

  const mapQuery = [businessName, address].filter(Boolean).join(', ').trim();
  const mapEmbedUrl = mapQuery ? `https://www.google.com/maps?q=${encodeURIComponent(mapQuery)}&output=embed` : '';

  return (
    <div className="space-y-5 max-w-5xl">
      {/* Top Hero Card matching screenshot */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-7 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-md border border-emerald-500/40 bg-emerald-950/50 px-2.5 py-1 text-xs font-medium text-emerald-300">
            FREE MODE • No Paid Subscription
          </span>
          <span className="inline-flex items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)]">
            {extras.verifyStatus}
          </span>
        </div>

        <div className="space-y-2 max-w-2xl">
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.12] text-[var(--text-primary)]">
            Google Business Profile Manager
          </h1>
          <p className="text-sm sm:text-base leading-relaxed text-[var(--text-secondary)]">
            Prepare, organize, and optimize your business listing for Google Search and Google Maps — with live map preview, descriptions &amp; posts, review reply drafting, and step-by-step verification guidance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="https://business.google.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] hover:border-[#eab308]/60 hover:text-[#fde047]"
          >
            <ExternalLink className="w-4 h-4" />
            Open business.google.com
          </a>

          <GoldButton onClick={() => void handleSave()} disabled={saving} className="px-4 py-2.5 text-sm font-semibold">
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Profile'}
          </GoldButton>

          <DeleteBtn
            confirming={confirmSection === 'hero'}
            onOpen={() => setConfirmSection('hero')}
            onAccept={() => void handleDeleteFullProfile()}
            onCancel={() => setConfirmSection(null)}
            prompt="Delete profile?"
            busy={deletingBusy}
            className="py-2.5 text-sm"
          />
        </div>

        {/* Profile Readiness Score */}
        <div className="space-y-2 pt-1 max-w-xl">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--text-secondary)]">Profile Readiness Score</span>
            <span className="font-bold text-[#fde047] tabular-nums">{readinessScore}%</span>
          </div>
          <div className="h-2.5 rounded-full bg-[var(--bg-canvas)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#facc15] transition-all duration-300"
              style={{ width: `${readinessScore}%` }}
            />
          </div>
        </div>

        {/* Verification Status */}
        <div className="space-y-2 max-w-xl">
          <FieldLabel>Verification Status:</FieldLabel>
          <select
            className={inputCls}
            value={extras.verifyStatus}
            onChange={(e) => updateExtras({ verifyStatus: e.target.value as VerifyStatus })}
          >
            <option value="Not Started">Not Started</option>
            <option value="Submitted to Google">Submitted to Google</option>
            <option value="Verification Pending">Verification Pending</option>
            <option value="Verified">Verified</option>
          </select>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            Status note: Profile details are being prepared here. Not yet submitted on Google. Only select &ldquo;Verified&rdquo; after Google officially confirms your listing.
          </p>
        </div>
      </div>

      {notice && <NoticeBanner type={notice.type} message={notice.message} onClose={() => setNotice(null)} />}

      {/* 4 Navigation Tabs matching screenshot */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'profile', label: 'Profile, Hours & Media', icon: Store },
            { id: 'maps', label: 'Google Maps & Location', icon: MapPin },
            { id: 'content', label: 'AI Content & Reviews', icon: Sparkles },
            { id: 'verify', label: 'Connect, Verify & Guides', icon: BookOpen },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs sm:text-sm font-medium cursor-pointer transition-colors ${
                active
                  ? 'border-[#eab308]/70 bg-[#2d1a3d] text-[#fde047]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: PROFILE, HOURS & MEDIA */}
      {activeTab === 'profile' && (
        <div className="space-y-5">
          {/* 1. Core Business Information (NAP & Category) */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2.5">
              <div className="flex items-start gap-2.5">
                <Lock className="w-4 h-4 text-[#fde047] shrink-0 mt-1" />
                <div>
                  <h2 className="text-lg font-semibold text-[var(--text-primary)]">Core Business Information (NAP &amp; Category)</h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Keep your Business Name, Address, and Phone (NAP) identical between your website and Google Business Profile.
                  </p>
                </div>
              </div>
              <DeleteBtn
                confirming={confirmSection === 'nap'}
                onOpen={() => setConfirmSection('nap')}
                onAccept={() => {
                  setBusinessName('');
                  setCategory('');
                  setPhone('');
                  setWebsiteUrl('');
                  setAddress('');
                  setDescription('');
                  updateExtras({ secondaryCategories: [] });
                  setConfirmSection(null);
                }}
                onCancel={() => setConfirmSection(null)}
                prompt="Clear NAP?"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel>Business Name</FieldLabel>
                <input className={inputCls} value={businessName} onChange={(e) => setBusinessName(e.target.value)} placeholder="e.g., Deccan Royal Menswear" />
              </div>
              <div>
                <FieldLabel>Primary Business Category</FieldLabel>
                <input className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)} placeholder="e.g., Men's Clothing Store" />
              </div>
              <div>
                <FieldLabel>Business Phone Number</FieldLabel>
                <input className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98480 12345" />
              </div>
              <div>
                <FieldLabel>Website URL</FieldLabel>
                <input className={inputCls} value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} placeholder="https://yourbusiness.in" />
              </div>
              <div className="sm:col-span-2">
                <FieldLabel>Full Business Address</FieldLabel>
                <input className={inputCls} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Street, Area, City, State, PIN" />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <FieldLabel>Business Description (Google Limit: 750 characters)</FieldLabel>
                  <span className="tabular-nums text-[var(--text-muted)]">{description.length} / 750</span>
                </div>
                <textarea
                  rows={4}
                  maxLength={750}
                  className={inputCls}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Delivering dependable quality, transparent service, and modern customer experiences..."
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => copyText('desc', description)}
                    className="inline-flex items-center gap-1.5 text-xs text-[#fde047] hover:underline cursor-pointer"
                  >
                    {copiedKey === 'desc' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === 'desc' ? 'Copied!' : 'Copy Description'}
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <FieldLabel>Secondary Categories</FieldLabel>
              <div className="flex gap-2">
                <input
                  className={inputCls}
                  value={secCatInput}
                  onChange={(e) => setSecCatInput(e.target.value)}
                  placeholder="e.g., Custom Tailor, Wedding Store"
                />
                <button
                  type="button"
                  onClick={() => {
                    const v = secCatInput.trim();
                    if (!v || extras.secondaryCategories.includes(v)) return;
                    updateExtras({ secondaryCategories: [...extras.secondaryCategories, v] });
                    setSecCatInput('');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[#eab308]/60 shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
              {extras.secondaryCategories.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {extras.secondaryCategories.map((c) => (
                    <span key={c} className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs text-[var(--text-primary)]">
                      {c}
                      <button
                        type="button"
                        onClick={() => updateExtras({ secondaryCategories: extras.secondaryCategories.filter((x) => x !== c) })}
                        className="text-[var(--text-muted)] hover:text-rose-300 cursor-pointer"
                        aria-label={`Remove ${c}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 2. Opening & Closing Hours */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2.5">
              <div className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-[#fde047] shrink-0 mt-1" />
                <div>
                  <h2 className="text-lg font-semibold text-[var(--text-primary)]">Opening &amp; Closing Hours</h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">Configure day-by-day store hours and copy the formatted summary for Google.</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => copyText('hours', formatHoursSummary())}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] hover:border-[#eab308]/60 cursor-pointer"
                >
                  {copiedKey === 'hours' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'hours' ? 'Copied!' : 'Copy Hours'}
                </button>
                <DeleteBtn
                  confirming={confirmSection === 'hours'}
                  onOpen={() => setConfirmSection('hours')}
                  onAccept={() => {
                    updateExtras({ weeklyHours: DEFAULT_HOURS.map((h) => ({ ...h, open: false })) });
                    setConfirmSection(null);
                  }}
                  onCancel={() => setConfirmSection(null)}
                  prompt="Clear all hours?"
                />
              </div>
            </div>

            <div className="space-y-2">
              {extras.weeklyHours.map((h, idx) => (
                <div key={h.day} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2.5 text-sm font-medium text-[var(--text-primary)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={h.open}
                        onChange={(e) => {
                          const next = [...extras.weeklyHours];
                          next[idx] = { ...h, open: e.target.checked };
                          updateExtras({ weeklyHours: next });
                        }}
                        className="accent-[#facc15] w-4 h-4 rounded"
                      />
                      {h.day}
                    </label>
                    {!h.open && <span className="text-xs text-[var(--text-muted)]">Closed</span>}
                  </div>
                  {h.open && (
                    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                      <select
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                        value={h.from}
                        onChange={(e) => {
                          const next = [...extras.weeklyHours];
                          next[idx] = { ...h, from: e.target.value };
                          updateExtras({ weeklyHours: next });
                        }}
                      >
                        {TIME_OPTIONS.map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                      <span className="text-xs text-[var(--text-muted)]">–</span>
                      <select
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                        value={h.to}
                        onChange={(e) => {
                          const next = [...extras.weeklyHours];
                          next[idx] = { ...h, to: e.target.value };
                          updateExtras({ weeklyHours: next });
                        }}
                      >
                        {TIME_OPTIONS.map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* 3. Business Attributes */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2.5">
              <div className="flex items-start gap-2.5">
                <Award className="w-4 h-4 text-[#fde047] shrink-0 mt-1" />
                <div>
                  <h2 className="text-lg font-semibold text-[var(--text-primary)]">Business Attributes</h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">Highlight amenities and service options shown on your Google profile.</p>
                </div>
              </div>
              <DeleteBtn
                confirming={confirmSection === 'attrs'}
                onOpen={() => setConfirmSection('attrs')}
                onAccept={() => {
                  updateExtras({ attributes: [] });
                  setConfirmSection(null);
                }}
                onCancel={() => setConfirmSection(null)}
                prompt="Clear attributes?"
              />
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {ALL_ATTRIBUTES.map((attr) => {
                const checked = extras.attributes.includes(attr);
                return (
                  <label
                    key={attr}
                    className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs cursor-pointer transition-colors ${
                      checked
                        ? 'border-[#eab308]/60 bg-[#2d2116] text-[#fde047] font-medium'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        updateExtras({
                          attributes: checked
                            ? extras.attributes.filter((x) => x !== attr)
                            : [...extras.attributes, attr],
                        })
                      }
                      className="accent-[#facc15] w-4 h-4 shrink-0"
                    />
                    <span>{attr}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* 4. Service Areas */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2.5">
              <div className="flex items-start gap-2.5">
                <Navigation className="w-4 h-4 text-[#fde047] shrink-0 mt-1" />
                <div>
                  <h2 className="text-lg font-semibold text-[var(--text-primary)]">Service Areas</h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">Add cities, neighborhoods, or pincodes where you deliver or visit customers.</p>
                </div>
              </div>
              <DeleteBtn
                confirming={confirmSection === 'areas'}
                onOpen={() => setConfirmSection('areas')}
                onAccept={() => {
                  updateExtras({ serviceAreas: [] });
                  setConfirmSection(null);
                }}
                onCancel={() => setConfirmSection(null)}
                prompt="Clear areas?"
              />
            </div>

            <div className="flex gap-2">
              <input
                className={inputCls}
                value={areaInput}
                onChange={(e) => setAreaInput(e.target.value)}
                placeholder="e.g., Banjara Hills, Hyderabad 500034"
              />
              <GoldButton
                onClick={() => {
                  const v = areaInput.trim();
                  if (!v || extras.serviceAreas.includes(v)) return;
                  updateExtras({ serviceAreas: [...extras.serviceAreas, v] });
                  setAreaInput('');
                }}
                className="shrink-0"
              >
                <Plus className="w-4 h-4" />
                Add
              </GoldButton>
            </div>

            {extras.serviceAreas.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {extras.serviceAreas.map((a) => (
                  <span key={a} className="inline-flex items-center gap-1.5 rounded-lg border border-[#eab308]/45 bg-[#2a1d19] px-3 py-1.5 text-xs text-[#fde047]">
                    <MapPin className="w-3 h-3" />
                    {a}
                    <button
                      type="button"
                      onClick={() => updateExtras({ serviceAreas: extras.serviceAreas.filter((x) => x !== a) })}
                      className="text-rose-300 hover:text-white cursor-pointer"
                      aria-label={`Remove ${a}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* 5. Products & Services Catalog */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2.5">
              <div className="flex items-start gap-2.5">
                <Tag className="w-4 h-4 text-[#fde047] shrink-0 mt-1" />
                <div>
                  <h2 className="text-lg font-semibold text-[var(--text-primary)]">Products &amp; Services Catalog</h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">List identical products &amp; prices on your Google Business Profile.</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => copyText('catalog', formatCatalogSummary())}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] hover:border-[#eab308]/60 cursor-pointer"
                >
                  {copiedKey === 'catalog' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'catalog' ? 'Copied!' : 'Copy Catalog'}
                </button>
                <DeleteBtn
                  confirming={confirmSection === 'catalog'}
                  onOpen={() => setConfirmSection('catalog')}
                  onAccept={() => {
                    updateExtras({ catalog: [] });
                    setConfirmSection(null);
                  }}
                  onCancel={() => setConfirmSection(null)}
                  prompt="Clear catalog?"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <input className={inputCls} value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="Product or Service Name" />
              <input className={inputCls} value={itemPrice} onChange={(e) => setItemPrice(e.target.value)} placeholder="Price (e.g., ₹1,499)" />
              <input className={`${inputCls} sm:col-span-2`} value={itemDesc} onChange={(e) => setItemDesc(e.target.value)} placeholder="Short description" />
            </div>
            <GoldButton
              onClick={() => {
                if (!itemName.trim()) return;
                updateExtras({
                  catalog: [
                    ...extras.catalog,
                    { id: `cat_${Date.now()}`, name: itemName.trim(), price: itemPrice.trim(), desc: itemDesc.trim() },
                  ],
                });
                setItemName('');
                setItemPrice('');
                setItemDesc('');
              }}
              className="w-full"
            >
              <Plus className="w-4 h-4" />
              Add Item
            </GoldButton>

            {extras.catalog.length > 0 && (
              <div className="space-y-2.5 pt-1">
                {extras.catalog.map((item) => (
                  <div key={item.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-semibold text-[var(--text-primary)]">{item.name}</span>
                        {item.price && <span className="font-semibold text-[#fde047]">{item.price}</span>}
                      </div>
                      {item.desc && <p className="text-xs text-[var(--text-secondary)]">{item.desc}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => updateExtras({ catalog: extras.catalog.filter((x) => x.id !== item.id) })}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-950/35 px-2.5 py-1.5 text-xs text-rose-300 hover:bg-rose-900/50 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 6. Business Logo */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-[#fde047]" />
                <h2 className="text-lg font-semibold text-[var(--text-primary)]">Business Logo</h2>
              </div>
              <DeleteBtn
                confirming={confirmSection === 'logo'}
                onOpen={() => setConfirmSection('logo')}
                onAccept={() => {
                  updateExtras({ logoDataUrl: '' });
                  setConfirmSection(null);
                }}
                onCancel={() => setConfirmSection(null)}
                prompt="Remove logo?"
              />
            </div>

            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-canvas)] min-h-[140px] flex items-center justify-center p-4">
              {extras.logoDataUrl ? (
                <img src={extras.logoDataUrl} alt="Business logo preview" className="max-h-32 max-w-32 object-contain rounded-xl" />
              ) : (
                <span className="text-xs text-[var(--text-muted)]">Square logo (720×720px recommended)</span>
              )}
            </div>

            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => handleLogoUpload(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => logoInputRef.current?.click()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-[#eab308]/50 bg-[#2a1545]/70 px-4 py-2.5 text-sm font-medium text-[#fde047] hover:bg-[#3a1d5e] cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              Upload Business Logo
            </button>
          </div>

          {/* 7. Store Photos & Videos */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">Store Photos &amp; Videos</h2>
              <DeleteBtn
                confirming={confirmSection === 'media'}
                onOpen={() => setConfirmSection('media')}
                onAccept={() => {
                  updateExtras({ photos: [], videoNotes: '' });
                  setConfirmSection(null);
                }}
                onCancel={() => setConfirmSection(null)}
                prompt="Clear media?"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <select
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)]"
                value={photoCategory}
                onChange={(e) => setPhotoCategory(e.target.value)}
              >
                <option>Exterior / Signage</option>
                <option>Interior</option>
                <option>Products</option>
                <option>Team</option>
              </select>
              <input
                className={`${inputCls} flex-1 min-w-[160px]`}
                value={photoCaption}
                onChange={(e) => setPhotoCaption(e.target.value)}
                placeholder="Photo caption (e.g., Main Entrance)"
              />
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => handleAddPhoto(e.target.files?.[0])}
              />
              <GoldButton onClick={() => handleAddPhoto()} className="shrink-0">
                <Upload className="w-4 h-4" />
                Add Photo
              </GoldButton>
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] hover:border-[#eab308]/50 cursor-pointer"
              >
                Pick File
              </button>
            </div>

            {extras.photos.length > 0 && (
              <div className="grid sm:grid-cols-2 gap-2.5">
                {extras.photos.map((ph) => (
                  <div key={ph.id} className="flex items-center justify-between gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {ph.dataUrl && <img src={ph.dataUrl} alt={ph.caption} className="w-10 h-10 rounded object-cover shrink-0" />}
                      <div className="min-w-0">
                        <div className="font-medium text-[var(--text-primary)] truncate">{ph.caption}</div>
                        <div className="text-[var(--text-muted)]">{ph.category}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => updateExtras({ photos: extras.photos.filter((x) => x.id !== ph.id) })}
                      className="rounded border border-rose-500/40 bg-rose-950/35 px-2 py-1 text-rose-300 hover:bg-rose-900/50 cursor-pointer shrink-0"
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="rounded-xl border border-[#eab308]/40 bg-[#211820] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#fde047]">
                <Video className="w-4 h-4 shrink-0" />
                Google Business Video Specs (Up to 30 seconds)
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Google accepts videos up to 30 seconds long, under 75 MB, at 720p or higher resolution. Record a steady walk-through showing your outdoor street signage, entrance, and workspace.
              </p>
              <textarea
                rows={3}
                className={inputCls}
                value={extras.videoNotes}
                onChange={(e) => updateExtras({ videoNotes: e.target.value })}
                placeholder="Notes for your storefront video shoot or link to prepared video clip..."
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: GOOGLE MAPS & LOCATION */}
      {activeTab === 'maps' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">Google Maps &amp; Location Preview</h2>
            <DeleteBtn
              confirming={confirmSection === 'maps'}
              onOpen={() => setConfirmSection('maps')}
              onAccept={() => {
                setMapsLink('');
                setAddress('');
                setConfirmSection(null);
              }}
              onCancel={() => setConfirmSection(null)}
              prompt="Clear location?"
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel>Business Address</FieldLabel>
              <input className={inputCls} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Street, Area, City, PIN" />
            </div>
            <div>
              <FieldLabel>Google Maps Share Link</FieldLabel>
              <input className={inputCls} value={mapsLink} onChange={(e) => setMapsLink(e.target.value)} placeholder="https://maps.google.com/..." />
            </div>
          </div>
          {mapEmbedUrl ? (
            <iframe
              title="Google Maps Preview"
              src={mapEmbedUrl}
              className="w-full h-[320px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              loading="lazy"
            />
          ) : (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-12 text-center text-xs text-[var(--text-muted)]">
              Enter your Business Name or Address above to preview on Google Maps.
            </div>
          )}
          {/^https?:\/\//i.test(mapsLink.trim()) && (
            <a
              href={mapsLink.trim()}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-xs font-medium text-[#fde047] hover:underline"
            >
              Open in Google Maps <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      )}

      {/* TAB 3: AI CONTENT & REVIEWS */}
      {activeTab === 'content' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">Posts &amp; Review Reply Drafts</h2>
            <DeleteBtn
              confirming={confirmSection === 'content'}
              onOpen={() => setConfirmSection('content')}
              onAccept={() => {
                updateExtras({ draftPost: '', reviewReply: '' });
                setConfirmSection(null);
              }}
              onCancel={() => setConfirmSection(null)}
              prompt="Clear drafts?"
            />
          </div>
          <div className="space-y-2">
            <FieldLabel>Google Update Post Draft</FieldLabel>
            <textarea rows={4} className={inputCls} value={extras.draftPost} onChange={(e) => updateExtras({ draftPost: e.target.value })} placeholder="Write a Google Business Profile offer or announcement..." />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => updateExtras({ draftPost: `Visit ${businessName || 'our store'} for the latest collection and fast local service. Call ${phone || 'us'} or explore ${websiteUrl || 'our website'} today!` })}
                className="rounded-lg border border-[#eab308]/45 bg-[#2a1545] px-3 py-1.5 text-xs text-[#fde047] cursor-pointer"
              >
                Use Store Update Template
              </button>
              <button
                type="button"
                onClick={() => copyText('post', extras.draftPost)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs text-[var(--text-primary)] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy Post
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <FieldLabel>Customer Review Reply Draft</FieldLabel>
            <textarea rows={4} className={inputCls} value={extras.reviewReply} onChange={(e) => updateExtras({ reviewReply: e.target.value })} placeholder="Draft a polite reply to a customer review..." />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => updateExtras({ reviewReply: `Thank you for visiting ${businessName || 'us'} and sharing your wonderful feedback! We look forward to serving you again soon.` })}
                className="rounded-lg border border-[#eab308]/45 bg-[#2a1545] px-3 py-1.5 text-xs text-[#fde047] cursor-pointer"
              >
                5★ Thank You Reply
              </button>
              <button
                type="button"
                onClick={() => copyText('reply', extras.reviewReply)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs text-[var(--text-primary)] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy Reply
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: CONNECT, VERIFY & GUIDES */}
      {activeTab === 'verify' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">
              Connect &amp; Verify Checklist ({extras.verifyStepsDone.length}/{VERIFY_CHECKLIST.length})
            </h2>
            <DeleteBtn
              confirming={confirmSection === 'verify'}
              onOpen={() => setConfirmSection('verify')}
              onAccept={() => {
                updateExtras({ verifyStepsDone: [] });
                setConfirmSection(null);
              }}
              onCancel={() => setConfirmSection(null)}
              prompt="Reset checklist?"
            />
          </div>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Direct syncing to Google Business Profile requires Google Business API approval. Copy your saved fields above into <strong>business.google.com</strong> to complete verification.
          </p>
          <div className="space-y-2">
            {VERIFY_CHECKLIST.map((step, idx) => {
              const done = extras.verifyStepsDone.includes(idx);
              return (
                <label key={step} className="flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={done}
                    onChange={() =>
                      updateExtras({
                        verifyStepsDone: done
                          ? extras.verifyStepsDone.filter((i) => i !== idx)
                          : [...extras.verifyStepsDone, idx],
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
    </div>
  );
}
