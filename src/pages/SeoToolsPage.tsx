import React, { useMemo, useRef, useState, useEffect } from 'react';
import {
  Sparkles,
  Save,
  Trash2,
  Tag,
  Monitor,
  Smartphone,
  Upload,
  Download,
  Copy,
  Check,
  Loader2,
  Search,
  RotateCcw,
  BookOpen,
} from 'lucide-react';
import { Panel, GoldButton, SubtleButton, FieldLabel, NoticeBanner, inputCls } from '../components/ui';
import { AuditComparisonPanel } from '../components/AuditComparisonPanel';
import { updateProject } from '../lib/firestoreService';
import { downloadTextFile } from '../lib/zipExport';
import type { Project, ServerHealth } from '../types';

interface SeoDraft {
  siteName: string;
  websiteUrl: string;
  pageSlug: string;
  pageTitle: string;
  metaDescription: string;
  keywords: string;
  ga4Id: string;
  faviconInitials: string;
  faviconDataUrl: string;
}

const DRAFT_STORAGE_KEY = 'sdl_seo_tools_draft_v1';

const EMPTY_DRAFT: SeoDraft = {
  siteName: '',
  websiteUrl: '',
  pageSlug: '',
  pageTitle: '',
  metaDescription: '',
  keywords: '',
  ga4Id: '',
  faviconInitials: 'SD',
  faviconDataUrl: '',
};

const GUIDE_STEPS = [
  {
    num: '01',
    title: 'Google Search Console Verification',
    body: 'After publishing your website to a live domain, visit search.google.com/search-console, add your domain property, and verify ownership via the DNS TXT record or HTML verification file provided by Google.',
  },
  {
    num: '02',
    title: 'Submit sitemap.xml for Google Indexing',
    body: 'Upload the generated sitemap.xml and robots.txt to your website root folder. Inside Google Search Console -> Sitemaps, enter sitemap.xml and click Submit so Googlebot discovers your pages.',
  },
  {
    num: '03',
    title: 'Google Business Profile (Local Maps SEO)',
    body: 'Register at business.google.com using the exact Business Name, Phone, Opening Hours, and Address shown on your website. Complete Google postcard/video verification to appear on Google Maps.',
  },
  {
    num: '04',
    title: 'Google Analytics (GA4)',
    body: 'Create a free GA4 property at analytics.google.com, copy your Measurement ID (G-XXXXXXXXXX), and paste it above so analytics embeds into your exported HTML & ZIP.',
  },
  {
    num: '05',
    title: 'Custom Domain & HTTPS Enforcement',
    body: 'Ensure your domain serves over HTTPS with a valid SSL certificate (automatic on Netlify, Cloudflare Pages, and Vercel). Search engines prioritize secure HTTPS pages.',
  },
];

function escapeAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeXml(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeInitials(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 2);
  return cleaned || 'SD';
}

function deriveInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return sanitizeInitials(words[0][0] + words[1][0]);
  if (words.length === 1) return sanitizeInitials(words[0].slice(0, 2));
  return 'SD';
}

function buildFaviconSvg(initialsRaw: string): string {
  const initials = sanitizeInitials(initialsRaw);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
  <rect width="96" height="96" rx="48" fill="#0a0612"/>
  <circle cx="48" cy="48" r="42" fill="none" stroke="#eab308" stroke-width="3.5"/>
  <circle cx="48" cy="48" r="35" fill="none" stroke="#a855f7" stroke-opacity="0.35" stroke-width="1.5"/>
  <text x="48" y="57" text-anchor="middle" font-family="Georgia, serif" font-size="34" font-weight="700" fill="#fde047" letter-spacing="1">${escapeXml(initials)}</text>
</svg>`;
}

function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return 'https://yourwebsite.com';
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return withProto.replace(/\/+$/, '');
}

function normalizeSlug(raw: string): string {
  return raw
    .trim()
    .replace(/\s*\/\s*/g, '/')
    .replace(/^\/+|\/+$/g, '')
    .replace(/[^a-zA-Z0-9/_-]/g, '-');
}

function draftFromProject(p: Project): SeoDraft {
  const name = p.businessName || p.name || '';
  return {
    siteName: name,
    websiteUrl: p.liveUrl || '',
    pageSlug: '',
    pageTitle: p.seoTitle || (name ? `${name} — Official Website` : ''),
    metaDescription: p.seoDescription || (p.description ? p.description.slice(0, 155) : ''),
    keywords: p.seoKeywords || '',
    ga4Id: '',
    faviconInitials: deriveInitials(name),
    faviconDataUrl: '',
  };
}

function loadSavedDraft(): SeoDraft {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return EMPTY_DRAFT;
    const parsed = JSON.parse(raw) as Partial<SeoDraft>;
    return {
      siteName: typeof parsed.siteName === 'string' ? parsed.siteName : '',
      websiteUrl: typeof parsed.websiteUrl === 'string' ? parsed.websiteUrl : '',
      pageSlug: typeof parsed.pageSlug === 'string' ? parsed.pageSlug : '',
      pageTitle: typeof parsed.pageTitle === 'string' ? parsed.pageTitle : '',
      metaDescription: typeof parsed.metaDescription === 'string' ? parsed.metaDescription : '',
      keywords: typeof parsed.keywords === 'string' ? parsed.keywords : '',
      ga4Id: typeof parsed.ga4Id === 'string' ? parsed.ga4Id : '',
      faviconInitials: typeof parsed.faviconInitials === 'string' ? parsed.faviconInitials : 'SD',
      faviconDataUrl:
        typeof parsed.faviconDataUrl === 'string' && parsed.faviconDataUrl.startsWith('data:image/')
          ? parsed.faviconDataUrl
          : '',
    };
  } catch {
    return EMPTY_DRAFT;
  }
}

function DeleteControl({
  id,
  confirmId,
  onAsk,
  onCancel,
  onAccept,
  label = 'Delete',
  size = 'md',
}: {
  id: string;
  confirmId: string | null;
  onAsk: (id: string) => void;
  onCancel: () => void;
  onAccept: () => void;
  label?: string;
  size?: 'sm' | 'md';
}) {
  const padCls = size === 'sm' ? 'px-2.5 py-1.5 min-h-[32px] text-xs' : 'px-3.5 py-2 min-h-[40px] text-sm';
  if (confirmId === id) {
    return (
      <div className="inline-flex items-center gap-1.5 flex-wrap shrink-0">
        <button
          type="button"
          onClick={() => {
            onAccept();
            onCancel();
          }}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${padCls}`}
        >
          <Trash2 className="w-3.5 h-3.5" />
          Accept Delete
        </button>
        <button
          type="button"
          onClick={onCancel}
          className={`inline-flex items-center justify-center rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${padCls}`}
        >
          Cancel
        </button>
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={() => onAsk(id)}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-950/35 border border-rose-500/45 text-rose-300 hover:bg-rose-950/65 hover:border-rose-400 font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${padCls}`}
    >
      <Trash2 className="w-3.5 h-3.5" />
      {label}
    </button>
  );
}

export function SeoToolsPage({
  projects,
  health,
  onReload,
}: {
  projects: Project[];
  health?: ServerHealth | null;
  onReload: () => Promise<void>;
}) {
  const [selectedId, setSelectedId] = useState<string>(projects[0]?.id || '');
  const [draft, setDraft] = useState<SeoDraft>(() => {
    const saved = loadSavedDraft();
    if (saved.siteName || saved.pageTitle || saved.websiteUrl || saved.metaDescription) {
      return saved;
    }
    return projects[0] ? draftFromProject(projects[0]) : EMPTY_DRAFT;
  });

  const [showLabels, setShowLabels] = useState(true);
  const [deviceView, setDeviceView] = useState<'desktop' | 'mobile'>('desktop');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [optimizing, setOptimizing] = useState(false);
  const [copiedTags, setCopiedTags] = useState(false);

  // Section-level deletion / clear toggles
  const [tagsCleared, setTagsCleared] = useState(false);
  const [sitemapCleared, setSitemapCleared] = useState(false);
  const [robotsCleared, setRobotsCleared] = useState(false);
  const [schemaCleared, setSchemaCleared] = useState(false);
  const [showGuide, setShowGuide] = useState(true);

  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const project = projects.find((p) => p.id === selectedId) || null;

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // ignore storage quota errors
    }
  }, [draft]);

  const updateField = <K extends keyof SeoDraft>(key: K, value: SeoDraft[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    if (tagsCleared) setTagsCleared(false);
  };

  const handleProjectChange = (nextId: string) => {
    setSelectedId(nextId);
    const next = projects.find((p) => p.id === nextId);
    if (next) {
      setDraft(draftFromProject(next));
      setTagsCleared(false);
      setSitemapCleared(false);
      setRobotsCleared(false);
      setSchemaCleared(false);
    }
  };

  const baseUrl = useMemo(() => normalizeBaseUrl(draft.websiteUrl), [draft.websiteUrl]);
  const slugPath = useMemo(() => normalizeSlug(draft.pageSlug), [draft.pageSlug]);
  const canonicalUrl = slugPath ? `${baseUrl}/${slugPath}` : baseUrl;

  const displaySiteName = draft.siteName.trim() || 'Your Website Name';
  const displayTitle = draft.pageTitle.trim() || `${displaySiteName} — Official Website`;
  const displayDesc =
    draft.metaDescription.trim() ||
    `${displaySiteName} — Explore products, services, opening hours, and direct customer support.`;

  const svgMarkup = useMemo(() => buildFaviconSvg(draft.faviconInitials), [draft.faviconInitials]);
  const svgDataUrl = useMemo(
    () => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`,
    [svgMarkup]
  );
  const activeFaviconSrc = draft.faviconDataUrl || svgDataUrl;

  const ga4Clean = draft.ga4Id.trim();
  const hasValidGa4 = /^G-[A-Z0-9]{4,20}$/i.test(ga4Clean);

  const generatedHeadTags = useMemo(() => {
    const lines = [
      '<!-- Google Search Appearance Meta Tags -->',
      `<title>${escapeAttr(displayTitle)}</title>`,
      `<meta name="description" content="${escapeAttr(displayDesc)}" />`,
      draft.keywords.trim() ? `<meta name="keywords" content="${escapeAttr(draft.keywords.trim())}" />` : null,
      `<meta name="application-name" content="${escapeAttr(displaySiteName)}" />`,
      `<link rel="canonical" href="${escapeAttr(canonicalUrl)}" />`,
      `<meta property="og:site_name" content="${escapeAttr(displaySiteName)}" />`,
      `<meta property="og:type" content="website" />`,
      `<meta property="og:title" content="${escapeAttr(displayTitle)}" />`,
      `<meta property="og:description" content="${escapeAttr(displayDesc)}" />`,
      `<meta property="og:url" content="${escapeAttr(canonicalUrl)}" />`,
      `<link rel="icon" type="${draft.faviconDataUrl ? 'image/png' : 'image/svg+xml'}" href="${draft.faviconDataUrl ? 'favicon.png' : svgDataUrl}" />`,
    ].filter(Boolean) as string[];

    if (hasValidGa4) {
      lines.push(
        `<!-- Google Analytics (GA4) -->`,
        `<script async src="https://www.googletagmanager.com/gtag/js?id=${escapeAttr(ga4Clean)}"></script>`,
        `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${escapeAttr(ga4Clean)}');</script>`
      );
    }
    return lines.join('\n');
  }, [displayTitle, displayDesc, draft.keywords, displaySiteName, canonicalUrl, draft.faviconDataUrl, svgDataUrl, hasValidGa4, ga4Clean]);

  const sitemapXml = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    const extraPages = (project?.pages || []).filter((p) => p.toLowerCase() !== 'home');
    const entries = [
      { loc: canonicalUrl, freq: 'weekly', priority: '1.0' },
      ...extraPages.map((p) => ({
        loc: `${baseUrl}/#${p.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`,
        freq: 'weekly',
        priority: '0.8',
      })),
    ];
    if (extraPages.length === 0) {
      entries.push(
        { loc: `${baseUrl}/#products`, freq: 'weekly', priority: '0.8' },
        { loc: `${baseUrl}/#contact`, freq: 'monthly', priority: '0.7' }
      );
    }
    const urlXml = entries
      .map(
        (e) =>
          `  <url>\n    <loc>${escapeXml(e.loc)}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${e.freq}</changefreq>\n    <priority>${e.priority}</priority>\n  </url>`
      )
      .join('\n');
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlXml}\n</urlset>`;
  }, [baseUrl, canonicalUrl, project?.pages]);

  const robotsTxt = useMemo(
    () => `User-agent: *\nAllow: /\n\nSitemap: ${baseUrl}/sitemap.xml\n`,
    [baseUrl]
  );

  const structuredDataJson = useMemo(() => {
    const websiteNode: Record<string, unknown> = {
      '@type': 'WebSite',
      name: displaySiteName,
      url: canonicalUrl,
    };
    if (draft.metaDescription.trim()) {
      websiteNode.description = draft.metaDescription.trim();
    }
    return JSON.stringify(
      {
        '@context': 'https://schema.org',
        '@graph': [websiteNode],
      },
      null,
      2
    );
  }, [displaySiteName, canonicalUrl, draft.metaDescription]);

  const handleSaveSeo = async () => {
    setSaving(true);
    setNotice(null);
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
      if (project) {
        await updateProject(project.id, {
          seoTitle: draft.pageTitle.trim().slice(0, 160),
          seoDescription: draft.metaDescription.trim().slice(0, 360),
          seoKeywords: draft.keywords.trim().slice(0, 300),
          liveUrl: draft.websiteUrl.trim().slice(0, 500),
        });
        await onReload();
        setNotice({ type: 'success', message: `SEO settings saved to "${project.name}" and local draft.` });
      } else {
        setNotice({
          type: 'success',
          message: 'SEO settings saved locally. Select a project above to also sync them to your cloud project.',
        });
      }
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Failed to save SEO settings.' });
    } finally {
      setSaving(false);
    }
  };

  const handleAiOptimize = async () => {
    if (health && !health.geminiConfigured) {
      setNotice({
        type: 'info',
        message: 'Gemini AI API key is not configured on the server yet. Add GEMINI_API_KEY in Settings > Secrets to enable AI Optimize SEO.',
      });
      return;
    }
    if (!draft.siteName.trim() && !draft.pageTitle.trim()) {
      setNotice({ type: 'error', message: 'Enter a Site Name or Page Title first so AI can optimize your SEO metadata.' });
      return;
    }
    setOptimizing(true);
    setNotice(null);
    try {
      const res = await fetch('/api/ai/optimize-seo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          siteName: draft.siteName.trim(),
          websiteUrl: draft.websiteUrl.trim(),
          pageTitle: draft.pageTitle.trim(),
          metaDescription: draft.metaDescription.trim(),
          keywords: draft.keywords.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.result) {
        setNotice({
          type: res.status === 503 ? 'info' : 'error',
          message: data.error || 'Could not optimize SEO metadata.',
        });
        return;
      }
      setDraft((prev) => ({
        ...prev,
        pageTitle: String(data.result.pageTitle || prev.pageTitle).slice(0, 120),
        metaDescription: String(data.result.metaDescription || prev.metaDescription).slice(0, 220),
        keywords: String(data.result.keywords || prev.keywords).slice(0, 300),
      }));
      setTagsCleared(false);
      setNotice({ type: 'success', message: 'AI SEO optimization applied. Review the SERP preview and click Save SEO Settings.' });
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'AI SEO request failed.' });
    } finally {
      setOptimizing(false);
    }
  };

  const handleClearAllSeo = async () => {
    setDraft(EMPTY_DRAFT);
    setTagsCleared(false);
    setSitemapCleared(false);
    setRobotsCleared(false);
    setSchemaCleared(false);
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
    if (project) {
      try {
        await updateProject(project.id, {
          seoTitle: '',
          seoDescription: '',
          seoKeywords: '',
        });
        await onReload();
        setNotice({ type: 'success', message: `All SEO settings cleared for "${project.name}".` });
        return;
      } catch (err) {
        setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Could not clear cloud SEO fields.' });
        return;
      }
    }
    setNotice({ type: 'success', message: 'All SEO settings cleared.' });
  };

  const handleCopyTags = async () => {
    try {
      await navigator.clipboard.writeText(generatedHeadTags);
      setCopiedTags(true);
      setTimeout(() => setCopiedTags(false), 1800);
    } catch {
      setNotice({ type: 'error', message: 'Clipboard copy was blocked by the browser. Select the code block and copy manually.' });
    }
  };

  const handleIconUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const allowed = ['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp', 'image/x-icon', 'image/vnd.microsoft.icon'];
    if (!allowed.includes(file.type)) {
      setNotice({ type: 'error', message: 'Please upload a PNG, JPG, SVG, WebP, or ICO icon image.' });
      return;
    }
    if (file.size > 512 * 1024) {
      setNotice({ type: 'error', message: 'Favicon file must be smaller than 512 KB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
        updateField('faviconDataUrl', reader.result);
        setNotice({ type: 'success', message: `Uploaded custom favicon "${file.name}".` });
      }
    };
    reader.readAsDataURL(file);
  };

  const titleCountColor =
    draft.pageTitle.length === 0
      ? 'text-[var(--text-muted)]'
      : draft.pageTitle.length <= 60
      ? 'text-emerald-400'
      : 'text-rose-400';

  const descCountColor =
    draft.metaDescription.length === 0
      ? 'text-[var(--text-muted)]'
      : draft.metaDescription.length <= 160
      ? 'text-[#fde047]'
      : 'text-rose-400';

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      {/* Header matching Screenshot */}
      <div className="space-y-3 pb-4 border-b border-[var(--border-subtle)]">
        <h1 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[var(--text-primary)]">
          SEO &amp; Google Tools
        </h1>
        <p className="text-sm text-[var(--text-secondary)] max-w-2xl leading-relaxed">
          Configure exactly how your website appears on Google Search — Site Name, URL, Page Title, Meta Description, and Favicon — plus sitemap.xml, robots.txt, and JSON-LD.
        </p>
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <GoldButton onClick={handleAiOptimize} disabled={optimizing}>
            {optimizing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            AI Optimize SEO
          </GoldButton>
          <SubtleButton onClick={handleSaveSeo} disabled={saving}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save SEO Settings
          </SubtleButton>
          <DeleteControl
            id="header-all"
            confirmId={confirmDeleteId}
            onAsk={setConfirmDeleteId}
            onCancel={() => setConfirmDeleteId(null)}
            onAccept={handleClearAllSeo}
          />
        </div>
      </div>

      {notice && <NoticeBanner type={notice.type} message={notice.message} onClose={() => setNotice(null)} />}

      {/* 1. Live Google Search Result Preview (SERP) */}
      <Panel className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Live Google Search Result Preview (SERP)
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Preview your Favicon, Site Name, URL, Page Title, and Meta Description in real time.
            </p>
          </div>
          <DeleteControl
            id="serp-preview"
            confirmId={confirmDeleteId}
            onAsk={setConfirmDeleteId}
            onCancel={() => setConfirmDeleteId(null)}
            onAccept={() => {
              setShowLabels(true);
              setDeviceView('desktop');
              setDraft((prev) => ({ ...prev, pageSlug: '', pageTitle: '', metaDescription: '' }));
              setNotice({ type: 'info', message: 'SERP preview title, slug, and description cleared.' });
            }}
            size="sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--accent-gold)]/70 text-[#fde047] bg-[var(--bg-canvas)] text-xs font-medium hover:bg-[var(--bg-elevated)] cursor-pointer transition-colors"
          >
            <Tag className="w-3.5 h-3.5" />
            {showLabels ? 'Hide Labels' : 'Show Labels'}
          </button>

          <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5">
            <button
              type="button"
              onClick={() => setDeviceView('desktop')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                deviceView === 'desktop'
                  ? 'bg-[var(--accent-gold)] text-[var(--accent-gold-text)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              Desktop
            </button>
            <button
              type="button"
              onClick={() => setDeviceView('mobile')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                deviceView === 'mobile'
                  ? 'bg-[var(--accent-gold)] text-[var(--accent-gold-text)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              Mobile
            </button>
          </div>
        </div>

        {/* White Google Search Simulation Card */}
        <div
          className={`mx-auto rounded-xl bg-white text-slate-900 shadow-lg border border-slate-200 overflow-hidden transition-all ${
            deviceView === 'mobile' ? 'max-w-[360px]' : 'w-full'
          }`}
        >
          {/* Simulated Google Header */}
          <div className="px-4 pt-3.5 pb-2 border-b border-slate-200 space-y-2.5">
            <div className="flex items-center gap-3">
              <div className="text-lg font-bold tracking-tight shrink-0 select-none">
                <span className="text-[#4285F4]">G</span>
                <span className="text-[#EA4335]">o</span>
                <span className="text-[#FBBC05]">o</span>
                <span className="text-[#4285F4]">g</span>
                <span className="text-[#34A853]">l</span>
                <span className="text-[#EA4335]">e</span>
              </div>
              <div className="flex-1 min-w-0 flex items-center justify-between gap-2 px-3 py-1.5 rounded-full bg-slate-50 border border-slate-200 shadow-xs text-xs text-slate-700">
                <span className="truncate">{displaySiteName}</span>
                <Search className="w-3.5 h-3.5 text-[#4285F4] shrink-0" />
              </div>
            </div>
            <div className="flex items-center gap-4 text-[11px] text-slate-500 overflow-x-auto no-scrollbar">
              <span className="font-semibold text-[#1a73e8] border-b-2 border-[#1a73e8] pb-1 whitespace-nowrap">All</span>
              <span className="pb-1 whitespace-nowrap">Images</span>
              <span className="pb-1 whitespace-nowrap">Shopping</span>
              <span className="pb-1 whitespace-nowrap">Videos</span>
              <span className="pb-1 whitespace-nowrap">News</span>
            </div>
          </div>

          {/* Result Preview */}
          <div className="p-4 space-y-2">
            <p className="text-[11px] text-slate-500">
              Live Search Appearance Simulation for {displaySiteName}
            </p>

            <div className="flex items-start gap-2.5 pt-1">
              <img
                src={activeFaviconSrc}
                alt="Site favicon preview"
                className="w-8 h-8 rounded-full object-cover shrink-0 border border-amber-300/60 bg-[#0a0612]"
              />
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-medium text-slate-900 leading-tight">{displaySiteName}</span>
                  {showLabels && (
                    <span className="inline-block px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-[10px] font-semibold text-amber-900">
                      ← Site Name
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-slate-600 break-all">{canonicalUrl}</span>
                  {showLabels && (
                    <span className="inline-block px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-[10px] font-semibold text-amber-900">
                      ← URL
                    </span>
                  )}
                </div>
              </div>
            </div>

            {showLabels && (
              <div>
                <span className="inline-block px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-[10px] font-semibold text-amber-900">
                  ↑ Favicon (Circular Icon)
                </span>
              </div>
            )}

            <div className="pt-0.5 space-y-1">
              <div className="text-lg font-medium text-[#1a0dab] hover:underline leading-snug break-words">
                {displayTitle}
              </div>
              {showLabels && (
                <div>
                  <span className="inline-block px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-[10px] font-semibold text-amber-900">
                    ← Page Title
                  </span>
                </div>
              )}
            </div>

            <div className="space-y-1">
              <p className="text-xs text-slate-700 leading-relaxed break-words">
                {displayDesc}
              </p>
              {showLabels && (
                <div>
                  <span className="inline-block px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-[10px] font-semibold text-amber-900">
                    ↑ Meta Description
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </Panel>

      {/* 2. Google Search Appearance Fields */}
      <Panel className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#fde047]">Google Search Appearance Fields</h2>
          <DeleteControl
            id="appearance-fields"
            confirmId={confirmDeleteId}
            onAsk={setConfirmDeleteId}
            onCancel={() => setConfirmDeleteId(null)}
            onAccept={() => {
              setDraft((prev) => ({
                ...prev,
                siteName: '',
                websiteUrl: '',
                pageSlug: '',
                pageTitle: '',
                metaDescription: '',
                keywords: '',
                ga4Id: '',
              }));
              setNotice({ type: 'info', message: 'Google Search Appearance fields cleared.' });
            }}
            size="sm"
          />
        </div>

        {projects.length > 0 && (
          <div>
            <FieldLabel htmlFor="seo-project-select">Load from Saved Website Project (Optional)</FieldLabel>
            <select
              id="seo-project-select"
              className={inputCls}
              value={selectedId}
              onChange={(e) => handleProjectChange(e.target.value)}
            >
              <option value="">Custom / No project linked</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label htmlFor="seo-site-name" className="text-xs font-medium text-[var(--text-secondary)]">
              1. Site Name (Shown above URL on Google)
            </label>
            <span className="text-[11px] text-[var(--text-muted)] shrink-0">og:site_name + WebSite Schema</span>
          </div>
          <input
            id="seo-site-name"
            className={inputCls}
            value={draft.siteName}
            onChange={(e) => {
              const val = e.target.value;
              setDraft((prev) => ({
                ...prev,
                siteName: val,
                faviconInitials: prev.faviconInitials === deriveInitials(prev.siteName) || !prev.siteName ? deriveInitials(val) : prev.faviconInitials,
              }));
            }}
            placeholder="e.g. Deccan Royal Menswear"
          />
        </div>

        <div>
          <FieldLabel htmlFor="seo-url">2. Website URL</FieldLabel>
          <input
            id="seo-url"
            className={inputCls}
            value={draft.websiteUrl}
            onChange={(e) => updateField('websiteUrl', e.target.value)}
            placeholder="https://yourwebsite.com"
          />
        </div>

        <div>
          <FieldLabel htmlFor="seo-slug">Page Slug (Optional)</FieldLabel>
          <input
            id="seo-slug"
            className={inputCls}
            value={draft.pageSlug}
            onChange={(e) => updateField('pageSlug', e.target.value)}
            placeholder="shop / watches"
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label htmlFor="seo-title" className="text-xs font-medium text-[var(--text-secondary)]">
              3. Page Title (Blue clickable heading)
            </label>
            <span className={`text-[11px] font-semibold tabular-nums shrink-0 ${titleCountColor}`}>
              {draft.pageTitle.length}/60 chars
            </span>
          </div>
          <input
            id="seo-title"
            className={inputCls}
            value={draft.pageTitle}
            onChange={(e) => updateField('pageTitle', e.target.value)}
            placeholder="Brand Name — Official Website"
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label htmlFor="seo-desc" className="text-xs font-medium text-[var(--text-secondary)]">
              4. Meta Description (Summary under title)
            </label>
            <span className={`text-[11px] font-semibold tabular-nums shrink-0 ${descCountColor}`}>
              {draft.metaDescription.length}/160 chars
            </span>
          </div>
          <textarea
            id="seo-desc"
            rows={3}
            className={inputCls}
            value={draft.metaDescription}
            onChange={(e) => updateField('metaDescription', e.target.value)}
            placeholder="Explore products, pricing, opening hours, and instant WhatsApp support."
          />
        </div>

        <div>
          <FieldLabel htmlFor="seo-keywords">SEO Keywords (comma separated)</FieldLabel>
          <input
            id="seo-keywords"
            className={inputCls}
            value={draft.keywords}
            onChange={(e) => updateField('keywords', e.target.value)}
            placeholder="business name, service, city, online store"
          />
        </div>

        <div>
          <FieldLabel htmlFor="seo-ga4">Google Analytics ID (GA4 Optional)</FieldLabel>
          <input
            id="seo-ga4"
            className={inputCls}
            value={draft.ga4Id}
            onChange={(e) => updateField('ga4Id', e.target.value)}
            placeholder="G-XXXXXXXXXX"
          />
          {ga4Clean && !hasValidGa4 && (
            <p className="mt-1 text-[11px] text-amber-300">
              Format should look like G-XXXXXXXXXX to embed the GA4 script tag.
            </p>
          )}
        </div>
      </Panel>

      {/* 3. Favicon (Google Search & Browser Tab Icon) */}
      <Panel className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#fde047]">5. Favicon (Google Search &amp; Browser Tab Icon)</h2>
          <DeleteControl
            id="favicon-card"
            confirmId={confirmDeleteId}
            onAsk={setConfirmDeleteId}
            onCancel={() => setConfirmDeleteId(null)}
            onAccept={() => {
              setDraft((prev) => ({ ...prev, faviconDataUrl: '', faviconInitials: 'SD' }));
              setNotice({ type: 'info', message: 'Custom favicon removed and monogram reset.' });
            }}
            size="sm"
          />
        </div>

        <div className="flex items-center gap-4">
          <img
            src={activeFaviconSrc}
            alt="Favicon preview"
            className="w-16 h-16 rounded-full object-cover border border-[var(--accent-gold)]/60 bg-[#0a0612] shrink-0"
          />
          <div className="space-y-2 min-w-0">
            <div className="text-sm font-semibold text-[var(--text-primary)]">
              {draft.faviconDataUrl ? 'Custom Uploaded Icon' : 'Auto-Generated Vector Favicon'}
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/svg+xml,image/webp,image/x-icon"
                className="hidden"
                onChange={handleIconUpload}
              />
              <SubtleButton
                onClick={() => fileInputRef.current?.click()}
                className="!px-3 !py-1.5 !min-h-[34px] !text-xs border-[var(--accent-gold)]/60 text-[#fde047]"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Icon
              </SubtleButton>
              <SubtleButton
                onClick={() => downloadTextFile(svgMarkup, 'favicon.svg', 'image/svg+xml')}
                className="!px-3 !py-1.5 !min-h-[34px] !text-xs"
              >
                <Download className="w-3.5 h-3.5" />
                Download SVG
              </SubtleButton>
            </div>
          </div>
        </div>

        <div className="max-w-[180px]">
          <FieldLabel htmlFor="seo-favicon-initials">Favicon Monogram Initials (2 letters)</FieldLabel>
          <input
            id="seo-favicon-initials"
            maxLength={2}
            className={`${inputCls} uppercase tracking-widest font-semibold`}
            value={draft.faviconInitials}
            onChange={(e) => updateField('faviconInitials', e.target.value.toUpperCase().slice(0, 2))}
            placeholder="SD"
          />
        </div>
      </Panel>

      {/* 4. Generated HTML <head> SEO Tags */}
      <Panel className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Generated HTML &lt;head&gt; SEO Tags</h2>
          <div className="flex items-center gap-2 flex-wrap">
            {tagsCleared ? (
              <button
                type="button"
                onClick={() => setTagsCleared(false)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[#fde047] hover:border-[var(--accent-gold)] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restore Tags
              </button>
            ) : (
              <button
                type="button"
                onClick={handleCopyTags}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-medium text-[#fde047] hover:border-[var(--accent-gold)] cursor-pointer"
              >
                {copiedTags ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedTags ? 'Copied!' : 'Copy Tags'}
              </button>
            )}
            <DeleteControl
              id="head-tags"
              confirmId={confirmDeleteId}
              onAsk={setConfirmDeleteId}
              onCancel={() => setConfirmDeleteId(null)}
              onAccept={() => setTagsCleared(true)}
              size="sm"
            />
          </div>
        </div>
        {tagsCleared ? (
          <p className="text-xs text-[var(--text-muted)] py-4 text-center rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
            HTML &lt;head&gt; preview cleared. Click &ldquo;Restore Tags&rdquo; or edit any field above to regenerate.
          </p>
        ) : (
          <pre className="p-3.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[11px] leading-relaxed font-mono text-purple-100/90 overflow-x-auto max-h-64">
            {generatedHeadTags}
          </pre>
        )}
      </Panel>

      {/* 5. Verification Status Notice */}
      <div className="rounded-xl bg-amber-950/35 border border-amber-500/45 px-4 py-3 text-xs text-amber-100/90 leading-relaxed">
        <strong className="text-[#fde047]">Verification Status:</strong> These tags, Favicon, WebSite JSON-LD, sitemap.xml, and robots.txt are automatically ready for your downloaded HTML and ZIP website. Actual Google Search Console verification, indexing, and Google Business Profile approval must be completed inside Google&apos;s official portals after your website is published online.
      </div>

      {/* 6. sitemap.xml */}
      <Panel className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[var(--text-primary)] font-mono">sitemap.xml</h2>
          <div className="flex items-center gap-2 flex-wrap">
            {sitemapCleared ? (
              <button
                type="button"
                onClick={() => setSitemapCleared(false)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[#fde047] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restore
              </button>
            ) : (
              <button
                type="button"
                onClick={() => downloadTextFile(sitemapXml, 'sitemap.xml', 'application/xml')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-medium text-[#fde047] hover:border-[var(--accent-gold)] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </button>
            )}
            <DeleteControl
              id="sitemap-card"
              confirmId={confirmDeleteId}
              onAsk={setConfirmDeleteId}
              onCancel={() => setConfirmDeleteId(null)}
              onAccept={() => setSitemapCleared(true)}
              size="sm"
            />
          </div>
        </div>
        {sitemapCleared ? (
          <p className="text-xs text-[var(--text-muted)] py-4 text-center rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
            sitemap.xml cleared. Click &ldquo;Restore&rdquo; to regenerate.
          </p>
        ) : (
          <pre className="p-3.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[11px] leading-relaxed font-mono text-purple-100/90 overflow-x-auto max-h-60">
            {sitemapXml}
          </pre>
        )}
      </Panel>

      {/* 7. robots.txt */}
      <Panel className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[var(--text-primary)] font-mono">robots.txt</h2>
          <div className="flex items-center gap-2 flex-wrap">
            {robotsCleared ? (
              <button
                type="button"
                onClick={() => setRobotsCleared(false)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[#fde047] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restore
              </button>
            ) : (
              <button
                type="button"
                onClick={() => downloadTextFile(robotsTxt, 'robots.txt')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-medium text-[#fde047] hover:border-[var(--accent-gold)] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </button>
            )}
            <DeleteControl
              id="robots-card"
              confirmId={confirmDeleteId}
              onAsk={setConfirmDeleteId}
              onCancel={() => setConfirmDeleteId(null)}
              onAccept={() => setRobotsCleared(true)}
              size="sm"
            />
          </div>
        </div>
        {robotsCleared ? (
          <p className="text-xs text-[var(--text-muted)] py-4 text-center rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
            robots.txt cleared. Click &ldquo;Restore&rdquo; to regenerate.
          </p>
        ) : (
          <pre className="p-3.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[11px] leading-relaxed font-mono text-purple-100/90 overflow-x-auto">
            {robotsTxt}
          </pre>
        )}
      </Panel>

      {/* 8. structured-data.json */}
      <Panel className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[var(--text-primary)] font-mono">structured-data.json</h2>
          <div className="flex items-center gap-2 flex-wrap">
            {schemaCleared ? (
              <button
                type="button"
                onClick={() => setSchemaCleared(false)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[#fde047] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restore
              </button>
            ) : (
              <button
                type="button"
                onClick={() => downloadTextFile(structuredDataJson, 'structured-data.json', 'application/json')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-medium text-[#fde047] hover:border-[var(--accent-gold)] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </button>
            )}
            <DeleteControl
              id="schema-card"
              confirmId={confirmDeleteId}
              onAsk={setConfirmDeleteId}
              onCancel={() => setConfirmDeleteId(null)}
              onAccept={() => setSchemaCleared(true)}
              size="sm"
            />
          </div>
        </div>
        {schemaCleared ? (
          <p className="text-xs text-[var(--text-muted)] py-4 text-center rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
            structured-data.json cleared. Click &ldquo;Restore&rdquo; to regenerate.
          </p>
        ) : (
          <pre className="p-3.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[11px] leading-relaxed font-mono text-purple-100/90 overflow-x-auto max-h-64">
            {structuredDataJson}
          </pre>
        )}
      </Panel>

      {/* 9. Step-by-Step Google Indexing & Business Setup Guide */}
      {showGuide ? (
        <Panel className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Step-by-Step Google Indexing &amp; Business Setup Guide
            </h2>
            <DeleteControl
              id="setup-guide"
              confirmId={confirmDeleteId}
              onAsk={setConfirmDeleteId}
              onCancel={() => setConfirmDeleteId(null)}
              onAccept={() => setShowGuide(false)}
              size="sm"
            />
          </div>
          <div className="space-y-3">
            {GUIDE_STEPS.map((step) => (
              <div
                key={step.num}
                className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-4 space-y-1.5"
              >
                <div className="text-sm font-semibold text-[#fde047]">
                  {step.num}. {step.title}
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{step.body}</p>
              </div>
            ))}
          </div>
        </Panel>
      ) : (
        <Panel className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <BookOpen className="w-4 h-4 text-[#fde047]" />
            Step-by-Step Google Indexing &amp; Business Setup Guide hidden.
          </div>
          <SubtleButton onClick={() => setShowGuide(true)} className="!px-3 !py-1.5 !min-h-[34px] !text-xs">
            Show Guide
          </SubtleButton>
        </Panel>
      )}

      {/* 10. Real Automatic Website Audit & Crawl Comparison */}
      <AuditComparisonPanel defaultUrl={draft.websiteUrl} />
    </div>
  );
}
