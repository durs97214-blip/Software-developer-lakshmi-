import { useMemo, useState } from 'react';
import JSZip from 'jszip';
import {
  FileArchive,
  FileCode2,
  FileText,
  Code2,
  Download,
  Trash2,
  Copy,
  Check,
  RotateCcw,
  Plus,
} from 'lucide-react';
import { Panel, GoldButton, SubtleButton, FieldLabel, NoticeBanner, inputCls } from '../components/ui';
import { deleteOwnedDoc } from '../lib/firestoreService';
import { downloadTextFile, generateRobotsTxt, generateSitemapXml, triggerDownload } from '../lib/zipExport';
import type { NavId, Project } from '../types';

type PreviewTabId =
  | 'index.html'
  | 'css/styles.css'
  | 'js/main.js'
  | 'README.md'
  | 'sitemap.xml'
  | 'robots.txt'
  | 'manifest.json'
  | 'favicon.svg'
  | 'structured-data.json'
  | 'privacy-policy.html';

const PREVIEW_TABS: PreviewTabId[] = [
  'index.html',
  'css/styles.css',
  'js/main.js',
  'README.md',
  'sitemap.xml',
  'robots.txt',
  'manifest.json',
  'favicon.svg',
  'structured-data.json',
  'privacy-policy.html',
];

const SEO_DRAFT_KEY = 'sdl_seo_tools_draft_v1';

interface SavedSeoDraft {
  siteName?: string;
  websiteUrl?: string;
  pageTitle?: string;
  metaDescription?: string;
  keywords?: string;
  ga4Id?: string;
  faviconInitials?: string;
}

function readSeoDraft(): SavedSeoDraft {
  try {
    const raw = localStorage.getItem(SEO_DRAFT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? (parsed as SavedSeoDraft) : {};
  } catch {
    return {};
  }
}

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

function sanitizeInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const raw = words.length >= 2 ? words[0][0] + words[1][0] : words[0]?.slice(0, 2) || 'SD';
  return raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 2) || 'SD';
}

function buildFaviconSvg(initials: string): string {
  const safe = initials.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 2) || 'SD';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
  <rect width="96" height="96" rx="48" fill="#0a0612"/>
  <circle cx="48" cy="48" r="42" fill="none" stroke="#eab308" stroke-width="3.5"/>
  <text x="48" y="57" text-anchor="middle" font-family="Georgia, serif" font-size="34" font-weight="700" fill="#fde047">${escapeXml(safe)}</text>
</svg>`;
}

function buildPrivacyPolicyHtml(siteName: string, contactEmail: string, baseUrl: string): string {
  const safeName = escapeAttr(siteName);
  const safeEmail = escapeAttr(contactEmail || 'support@yourwebsite.com');
  const safeUrl = escapeAttr(baseUrl);
  const updated = new Date().toISOString().split('T')[0];
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Privacy Policy — ${safeName}</title>
  <style>
    body { font-family: system-ui, sans-serif; line-height: 1.65; max-width: 760px; margin: 0 auto; padding: 32px 20px; color: #1f1b24; background: #faf9fc; }
    h1, h2 { color: #120820; }
    a { color: #6d28d9; }
    .meta { color: #645a70; font-size: 0.9rem; margin-bottom: 24px; }
  </style>
</head>
<body>
  <h1>Privacy Policy</h1>
  <p class="meta">Last updated: ${updated} · Website: <a href="${safeUrl}">${safeUrl}</a></p>
  <p>${safeName} respects your privacy. This policy explains what information may be collected when you visit our website or contact us.</p>
  <h2>Information We Collect</h2>
  <p>We only collect information you voluntarily submit through contact forms, email, phone, or WhatsApp inquiries (such as your name, email address, phone number, and message details).</p>
  <h2>How We Use Information</h2>
  <p>Submitted information is used solely to respond to your inquiries, deliver requested products or services, and improve our website experience. We do not sell personal information to third parties.</p>
  <h2>Cookies &amp; Analytics</h2>
  <p>If analytics tools are enabled, anonymized usage statistics may be collected to understand site performance and visitor preferences.</p>
  <h2>Contact Us</h2>
  <p>If you have questions about this privacy policy or wish to update or remove your information, please email <a href="mailto:${safeEmail}">${safeEmail}</a>.</p>
</body>
</html>`;
}

function buildPackageFiles(project: Project) {
  const seo = readSeoDraft();
  const siteName = (project.businessName || seo.siteName || project.name || 'Website').trim();
  const rawUrl = (project.liveUrl || seo.websiteUrl || 'https://example.com').trim();
  const baseUrl = (/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`).replace(/\/+$/, '');
  const title = (project.seoTitle || seo.pageTitle || `${siteName} — Official Website`).trim();
  const description = (
    project.seoDescription ||
    seo.metaDescription ||
    project.description ||
    `${siteName} — built with Software Developer Lakshmi.`
  ).trim();
  const keywords = (project.seoKeywords || seo.keywords || '').trim();
  const ga4 = (seo.ga4Id || '').trim();
  const hasValidGa4 = /^G-[A-Z0-9]{4,20}$/i.test(ga4);
  const initials = seo.faviconInitials?.trim() || sanitizeInitials(siteName);
  const faviconSvg = buildFaviconSvg(initials);
  const faviconDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(faviconSvg)}`;

  const structuredData = JSON.stringify(
    {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebSite',
          name: siteName,
          url: baseUrl,
          description,
        },
      ],
    },
    null,
    2
  );

  const manifestJson = JSON.stringify(
    {
      name: siteName,
      short_name: siteName.slice(0, 18),
      start_url: '/',
      display: 'standalone',
      background_color: '#0a0612',
      theme_color: '#eab308',
      icons: [
        {
          src: 'favicon.svg',
          sizes: 'any',
          type: 'image/svg+xml',
        },
      ],
    },
    null,
    2
  );

  const gaSnippet = hasValidGa4
    ? `\n  <script async src="https://www.googletagmanager.com/gtag/js?id=${escapeAttr(ga4)}"></script>\n  <script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${escapeAttr(ga4)}');</script>`
    : '';

  const indexHtmlLinked = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeAttr(title)}</title>
  <meta name="description" content="${escapeAttr(description)}" />
  ${keywords ? `<meta name="keywords" content="${escapeAttr(keywords)}" />\n  ` : ''}<meta name="application-name" content="${escapeAttr(siteName)}" />
  <link rel="canonical" href="${escapeAttr(baseUrl)}" />
  <meta property="og:site_name" content="${escapeAttr(siteName)}" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${escapeAttr(title)}" />
  <meta property="og:description" content="${escapeAttr(description)}" />
  <meta property="og:url" content="${escapeAttr(baseUrl)}" />
  <link rel="icon" type="image/svg+xml" href="./favicon.svg" />
  <link rel="manifest" href="./manifest.json" />
  <link rel="stylesheet" href="./css/styles.css" />
  <script type="application/ld+json">${structuredData.replace(/<\/script/gi, '<\\/script')}</script>${gaSnippet}
</head>
<body>
${project.html || ''}
  <script src="./js/main.js"></script>
</body>
</html>`;

  const standaloneHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeAttr(title)}</title>
  <meta name="description" content="${escapeAttr(description)}" />
  ${keywords ? `<meta name="keywords" content="${escapeAttr(keywords)}" />\n  ` : ''}<meta name="application-name" content="${escapeAttr(siteName)}" />
  <link rel="canonical" href="${escapeAttr(baseUrl)}" />
  <meta property="og:site_name" content="${escapeAttr(siteName)}" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${escapeAttr(title)}" />
  <meta property="og:description" content="${escapeAttr(description)}" />
  <meta property="og:url" content="${escapeAttr(baseUrl)}" />
  <link rel="icon" type="image/svg+xml" href="${faviconDataUrl}" />
  <script type="application/ld+json">${structuredData.replace(/<\/script/gi, '<\\/script')}</script>${gaSnippet}
  <style>
${project.css || ''}
  </style>
</head>
<body>
${project.html || ''}
  <script>
try {
${project.js || ''}
} catch (err) {
  console.error(err);
}
  </script>
</body>
</html>`;

  const sitemapXml = generateSitemapXml(baseUrl, project.pages || []);
  const robotsTxt = generateRobotsTxt(baseUrl);
  const privacyPolicyHtml = buildPrivacyPolicyHtml(siteName, project.contactEmail || '', baseUrl);
  const readmeMd = `# ${siteName}

Generated with Software Developer Lakshmi.

## Package Contents
- \`index.html\` — Main website page linked to CSS, JS, favicon, manifest, and JSON-LD SEO
- \`css/styles.css\` — Responsive stylesheet
- \`js/main.js\` — Client-side interactivity
- \`favicon.svg\` — Vector browser tab & Google Search icon
- \`manifest.json\` — Web App Manifest
- \`sitemap.xml\` — XML sitemap for Google Search Console
- \`robots.txt\` — Crawler directives
- \`structured-data.json\` — Schema.org WebSite JSON-LD
- \`privacy-policy.html\` — Basic privacy policy page

## Deployment
Upload this entire folder to Netlify Drop, Cloudflare Pages, Vercel, or GitHub Pages. HTTPS/SSL is provisioned automatically on those hosts.
`;

  const slug =
    project.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'website';

  const files: Record<PreviewTabId, string> = {
    'index.html': indexHtmlLinked,
    'css/styles.css': project.css || '/* No custom CSS styles added yet. */\n',
    'js/main.js': project.js || '// No custom JavaScript added yet.\n',
    'README.md': readmeMd,
    'sitemap.xml': sitemapXml,
    'robots.txt': robotsTxt,
    'manifest.json': manifestJson,
    'favicon.svg': faviconSvg,
    'structured-data.json': structuredData,
    'privacy-policy.html': privacyPolicyHtml,
  };

  return { slug, siteName, files, standaloneHtml };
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

export function DownloadPage({
  projects,
  onReload,
  onNavigate,
}: {
  projects: Project[];
  onReload?: () => Promise<void>;
  onNavigate?: (id: NavId) => void;
}) {
  const [selectedId, setSelectedId] = useState(projects[0]?.id || '');
  const [activeTab, setActiveTab] = useState<PreviewTabId>('index.html');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedTab, setCopiedTab] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [hiddenCards, setHiddenCards] = useState<{
    zip?: boolean;
    standalone?: boolean;
    seoPack?: boolean;
    preview?: boolean;
  }>({});
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  const project = projects.find((p) => p.id === selectedId) || projects[0] || null;
  const pkg = useMemo(() => (project ? buildPackageFiles(project) : null), [project]);

  const handleDownloadCompleteZip = async () => {
    if (!pkg) return;
    setBusyAction('zip');
    setNotice(null);
    try {
      const zip = new JSZip();
      for (const tab of PREVIEW_TABS) {
        zip.file(tab, pkg.files[tab]);
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      triggerDownload(blob, `${pkg.slug}.zip`);
      setNotice({ type: 'success', message: `Downloaded complete website package "${pkg.slug}.zip".` });
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'ZIP export failed.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadStandalone = () => {
    if (!pkg) return;
    downloadTextFile(pkg.standaloneHtml, 'index.html', 'text/html;charset=utf-8');
    setNotice({ type: 'success', message: 'Downloaded self-contained standalone index.html.' });
  };

  const handleDownloadSeoPack = async () => {
    if (!pkg) return;
    setBusyAction('seo');
    setNotice(null);
    try {
      const zip = new JSZip();
      zip.file('sitemap.xml', pkg.files['sitemap.xml']);
      zip.file('robots.txt', pkg.files['robots.txt']);
      zip.file('favicon.svg', pkg.files['favicon.svg']);
      zip.file('structured-data.json', pkg.files['structured-data.json']);
      zip.file('privacy-policy.html', pkg.files['privacy-policy.html']);
      const blob = await zip.generateAsync({ type: 'blob' });
      triggerDownload(blob, `${pkg.slug}-seo-pack.zip`);
      setNotice({ type: 'success', message: `Downloaded SEO & Compliance pack "${pkg.slug}-seo-pack.zip".` });
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'SEO pack export failed.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteProject = async () => {
    if (!project) return;
    setBusyAction('delete');
    setNotice(null);
    try {
      await deleteOwnedDoc('projects', project.id);
      const remaining = projects.filter((p) => p.id !== project.id);
      setSelectedId(remaining[0]?.id || '');
      if (onReload) await onReload();
      setNotice({ type: 'success', message: `Deleted website project "${project.name}".` });
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Could not delete project.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyPreview = async () => {
    if (!pkg) return;
    try {
      await navigator.clipboard.writeText(pkg.files[activeTab]);
      setCopiedTab(true);
      setTimeout(() => setCopiedTab(false), 1800);
    } catch {
      setNotice({ type: 'error', message: 'Clipboard copy was blocked. Select the code and copy manually.' });
    }
  };

  const allHidden = Boolean(hiddenCards.zip && hiddenCards.standalone && hiddenCards.seoPack && hiddenCards.preview);

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      {/* Header matching Screenshot */}
      <div className="space-y-3 pb-4 border-b border-[var(--border-subtle)]">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <h1 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[var(--text-primary)] leading-tight">
              Automatic Website Download
            </h1>
            <p className="text-sm text-[var(--text-secondary)] max-w-2xl leading-relaxed">
              {project ? (
                <>
                  Export clean, production-ready source files for{' '}
                  <strong className="text-[var(--text-primary)]">{pkg?.siteName || project.name}</strong> with zero broken dependencies.
                </>
              ) : (
                'Export clean, production-ready website ZIP packages, standalone HTML, and SEO compliance packs.'
              )}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {project ? (
              <DeleteControl
                id="header-project"
                confirmId={confirmDeleteId}
                onAsk={setConfirmDeleteId}
                onCancel={() => setConfirmDeleteId(null)}
                onAccept={handleDeleteProject}
                label={busyAction === 'delete' ? 'Deleting...' : 'Delete'}
              />
            ) : (
              <DeleteControl
                id="header-reset"
                confirmId={confirmDeleteId}
                onAsk={setConfirmDeleteId}
                onCancel={() => setConfirmDeleteId(null)}
                onAccept={() => setHiddenCards({})}
                label="Delete"
              />
            )}
          </div>
        </div>

        {projects.length > 0 && (
          <div className="max-w-md pt-1">
            <FieldLabel htmlFor="dl-project-select">Selected Website Project</FieldLabel>
            <select
              id="dl-project-select"
              className={inputCls}
              value={project?.id || ''}
              onChange={(e) => {
                setSelectedId(e.target.value);
                setHiddenCards({});
              }}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.category})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {notice && <NoticeBanner type={notice.type} message={notice.message} onClose={() => setNotice(null)} />}

      {allHidden && (
        <Panel className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm text-[var(--text-secondary)]">All export cards are removed from view.</span>
          <SubtleButton onClick={() => setHiddenCards({})}>
            <RotateCcw className="w-4 h-4" />
            Restore Export Cards
          </SubtleButton>
        </Panel>
      )}

      {!project || !pkg ? (
        <Panel className="py-12 px-6 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex items-center justify-center">
            <FileArchive className="w-6 h-6 text-[var(--accent-gold)]" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">No Saved Website Projects Yet</h2>
            <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto">
              Create and save a website project first to export its Complete ZIP, standalone index.html, SEO &amp; Compliance Pack, and live source preview.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            {onNavigate && (
              <GoldButton onClick={() => onNavigate('create')}>
                <Plus className="w-4 h-4" />
                Create Website
              </GoldButton>
            )}
            <DeleteControl
              id="empty-reset"
              confirmId={confirmDeleteId}
              onAsk={setConfirmDeleteId}
              onCancel={() => setConfirmDeleteId(null)}
              onAccept={() => setNotice({ type: 'info', message: 'Nothing to delete — no website projects are saved.' })}
            />
          </div>
        </Panel>
      ) : (
        <div className="space-y-4">
          {/* Card 1: Complete Website ZIP */}
          {!hiddenCards.zip ? (
            <Panel className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <FileArchive className="w-6 h-6 text-[var(--accent-gold)] shrink-0" />
                <DeleteControl
                  id="card-zip"
                  confirmId={confirmDeleteId}
                  onAsk={setConfirmDeleteId}
                  onCancel={() => setConfirmDeleteId(null)}
                  onAccept={() => setHiddenCards((prev) => ({ ...prev, zip: true }))}
                  size="sm"
                />
              </div>
              <div className="space-y-2">
                <h2 className="text-xl font-semibold text-[var(--text-primary)]">Complete Website ZIP</h2>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  Includes <span className="font-mono text-purple-100/90">index.html</span>,{' '}
                  <span className="font-mono text-purple-100/90">css/styles.css</span>,{' '}
                  <span className="font-mono text-purple-100/90">js/main.js</span>,{' '}
                  <span className="font-mono text-purple-100/90">favicon.svg</span>,{' '}
                  <span className="font-mono text-purple-100/90">sitemap.xml</span>,{' '}
                  <span className="font-mono text-purple-100/90">robots.txt</span>,{' '}
                  <span className="font-mono text-purple-100/90">manifest.json</span>,{' '}
                  <span className="font-mono text-purple-100/90">structured-data.json</span>,{' '}
                  <span className="font-mono text-purple-100/90">privacy-policy.html</span>, and{' '}
                  <span className="font-mono text-purple-100/90">README.md</span>.
                </p>
              </div>
              <GoldButton
                onClick={handleDownloadCompleteZip}
                disabled={busyAction === 'zip'}
                className="w-full"
              >
                <Download className="w-4 h-4" />
                {busyAction === 'zip' ? 'Preparing ZIP...' : 'Download Complete ZIP'}
              </GoldButton>
            </Panel>
          ) : (
            <Panel className="flex items-center justify-between gap-3 py-3">
              <span className="text-xs text-[var(--text-muted)]">Complete Website ZIP card removed.</span>
              <SubtleButton
                onClick={() => setHiddenCards((prev) => ({ ...prev, zip: false }))}
                className="!px-3 !py-1.5 !min-h-[32px] !text-xs"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restore
              </SubtleButton>
            </Panel>
          )}

          {/* Card 2: Standalone index.html */}
          {!hiddenCards.standalone ? (
            <Panel className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <FileCode2 className="w-6 h-6 text-[var(--accent-gold)] shrink-0" />
                <DeleteControl
                  id="card-standalone"
                  confirmId={confirmDeleteId}
                  onAsk={setConfirmDeleteId}
                  onCancel={() => setConfirmDeleteId(null)}
                  onAccept={() => setHiddenCards((prev) => ({ ...prev, standalone: true }))}
                  size="sm"
                />
              </div>
              <div className="space-y-2">
                <h2 className="text-xl font-semibold text-[var(--text-primary)]">Standalone index.html</h2>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  Single self-contained HTML file with embedded CSS, JavaScript, SVG favicon, and JSON-LD SEO. Opens immediately on any phone or computer.
                </p>
              </div>
              <SubtleButton onClick={handleDownloadStandalone} className="w-full">
                <Download className="w-4 h-4 text-[var(--accent-gold)]" />
                Download index.html
              </SubtleButton>
            </Panel>
          ) : (
            <Panel className="flex items-center justify-between gap-3 py-3">
              <span className="text-xs text-[var(--text-muted)]">Standalone index.html card removed.</span>
              <SubtleButton
                onClick={() => setHiddenCards((prev) => ({ ...prev, standalone: false }))}
                className="!px-3 !py-1.5 !min-h-[32px] !text-xs"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restore
              </SubtleButton>
            </Panel>
          )}

          {/* Card 3: SEO & Compliance Pack */}
          {!hiddenCards.seoPack ? (
            <Panel className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <FileText className="w-6 h-6 text-[var(--accent-gold)] shrink-0" />
                <DeleteControl
                  id="card-seo-pack"
                  confirmId={confirmDeleteId}
                  onAsk={setConfirmDeleteId}
                  onCancel={() => setConfirmDeleteId(null)}
                  onAccept={() => setHiddenCards((prev) => ({ ...prev, seoPack: true }))}
                  size="sm"
                />
              </div>
              <div className="space-y-2">
                <h2 className="text-xl font-semibold text-[var(--text-primary)]">SEO &amp; Compliance Pack</h2>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  Download <span className="font-mono text-purple-100/90">sitemap.xml</span>,{' '}
                  <span className="font-mono text-purple-100/90">robots.txt</span>,{' '}
                  <span className="font-mono text-purple-100/90">favicon.svg</span>,{' '}
                  <span className="font-mono text-purple-100/90">structured-data.json</span>, and{' '}
                  <span className="font-mono text-purple-100/90">privacy-policy.html</span>.
                </p>
              </div>
              <SubtleButton
                onClick={handleDownloadSeoPack}
                disabled={busyAction === 'seo'}
                className="w-full"
              >
                <Download className="w-4 h-4 text-[var(--accent-gold)]" />
                {busyAction === 'seo' ? 'Preparing Pack...' : 'Download SEO Pack'}
              </SubtleButton>
            </Panel>
          ) : (
            <Panel className="flex items-center justify-between gap-3 py-3">
              <span className="text-xs text-[var(--text-muted)]">SEO &amp; Compliance Pack card removed.</span>
              <SubtleButton
                onClick={() => setHiddenCards((prev) => ({ ...prev, seoPack: false }))}
                className="!px-3 !py-1.5 !min-h-[32px] !text-xs"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restore
              </SubtleButton>
            </Panel>
          )}

          {/* Card 4: Generated Package Source Preview */}
          {!hiddenCards.preview ? (
            <Panel className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Code2 className="w-4 h-4 text-[var(--accent-gold)] shrink-0" />
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    Generated Package Source Preview
                  </h2>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleCopyPreview}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-medium text-[#fde047] hover:border-[var(--accent-gold)] cursor-pointer"
                  >
                    {copiedTab ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedTab ? 'Copied!' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        pkg.files[activeTab],
                        activeTab.split('/').pop() || activeTab,
                        activeTab.endsWith('.html')
                          ? 'text/html;charset=utf-8'
                          : activeTab.endsWith('.css')
                          ? 'text/css;charset=utf-8'
                          : activeTab.endsWith('.js')
                          ? 'application/javascript;charset=utf-8'
                          : activeTab.endsWith('.xml')
                          ? 'application/xml'
                          : activeTab.endsWith('.json')
                          ? 'application/json'
                          : activeTab.endsWith('.svg')
                          ? 'image/svg+xml'
                          : 'text/plain;charset=utf-8'
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-gold)] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    File
                  </button>
                  <DeleteControl
                    id="card-preview"
                    confirmId={confirmDeleteId}
                    onAsk={setConfirmDeleteId}
                    onCancel={() => setConfirmDeleteId(null)}
                    onAccept={() => setHiddenCards((prev) => ({ ...prev, preview: true }))}
                    size="sm"
                  />
                </div>
              </div>

              {/* Scrollable file tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {PREVIEW_TABS.map((tab) => {
                  const active = activeTab === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setActiveTab(tab)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--accent-gold)] text-[var(--accent-gold-text)]'
                          : 'bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent-gold)]/50'
                      }`}
                    >
                      {tab}
                    </button>
                  );
                })}
              </div>

              <pre className="p-4 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs leading-relaxed font-mono text-purple-100/90 overflow-x-auto max-h-[420px]">
                {pkg.files[activeTab]}
              </pre>
            </Panel>
          ) : (
            <Panel className="flex items-center justify-between gap-3 py-3">
              <span className="text-xs text-[var(--text-muted)]">Source Preview card removed.</span>
              <SubtleButton
                onClick={() => setHiddenCards((prev) => ({ ...prev, preview: false }))}
                className="!px-3 !py-1.5 !min-h-[32px] !text-xs"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restore
              </SubtleButton>
            </Panel>
          )}
        </div>
      )}
    </div>
  );
}
