import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Eye,
  Wand2,
  Monitor,
  Tablet,
  Smartphone,
  Maximize2,
  X,
  Upload,
  Trash2,
  Check,
  Sparkles,
  Download,
  FolderArchive,
  Save,
  SlidersHorizontal,
  Globe,
  RefreshCw,
  Loader2,
  RotateCcw,
  Image as ImageIcon,
  ArrowRight,
  Code2,
  ExternalLink,
} from 'lucide-react';
import {
  MOTION_TEMPLATES,
  MOTION_TEMPLATE_CATEGORIES,
  type MotionTemplate,
  type MotionTemplateCategory,
} from '../data/motionTemplates';
import { Panel, GoldButton, SubtleButton, FieldLabel, NoticeBanner, inputCls } from './ui';
import { TemplateUploadPromptStudio } from './TemplateUploadPromptStudio';
import { createProject, updateProject } from '../lib/firestoreService';
import { buildSrcDocPreview, downloadProjectZip, downloadTextFile } from '../lib/zipExport';
import type { NavId, Project, ServerHealth } from '../types';

type FilterMode = 'all' | 'free' | 'popular' | 'latest';
type PreviewViewport = 'desktop' | 'tablet' | 'mobile';
type InternalTab = 'gallery' | 'pricing';

const HIDDEN_KEY = 'sdl_hidden_motion_templates_v1';
const DRAFT_KEY = 'sdl_motion_workspace_draft_v1';

interface UploadedImage {
  id: string;
  name: string;
  dataUrl: string;
}

interface GeneratedSite {
  title: string;
  summary: string;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  html: string;
  css: string;
  js: string;
  savedProjectId?: string;
}

function buildInlineStandaloneHtml(site: {
  title: string;
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string;
  html: string;
  css: string;
  js: string;
}): string {
  const title = (site.seoTitle || site.title || 'Website').replace(/[<>]/g, '');
  const desc = (site.seoDescription || `${site.title} — Built with Software Developer Lakshmi`).replace(/"/g, '&quot;');
  const keywords = (site.seoKeywords || '').replace(/"/g, '&quot;');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <meta name="description" content="${desc}" />
  ${keywords ? `<meta name="keywords" content="${keywords}" />` : ''}
  <style>${site.css || ''}</style>
</head>
<body>
${site.html || ''}
<script>try{${site.js || ''}}catch(e){console.error(e);}</script>
</body>
</html>`;
}

function injectUploadedAssets(
  rawHtml: string,
  businessName: string,
  logo: UploadedImage | null,
  photos: UploadedImage[]
): string {
  let html = rawHtml;
  const safeAlt = businessName.replace(/"/g, '&quot;');

  if (logo?.dataUrl) {
    if (/data-user-logo=["']true["']/i.test(html)) {
      html = html.replace(
        /<img([^>]*data-user-logo=["']true["'][^>]*)>/gi,
        `<img$1 src="${logo.dataUrl}">`
      );
    } else {
      html = html.replace(
        /(<a[^>]*class=["'][^"']*brand[^"']*["'][^>]*>)/i,
        `$1<img src="${logo.dataUrl}" alt="${safeAlt} logo" style="height:32px;width:auto;object-fit:contain;border-radius:6px;vertical-align:middle;margin-right:8px;" />`
      );
    }
  }

  if (photos.length > 0) {
    let anyMarkerReplaced = false;
    photos.forEach((photo, idx) => {
      const markerRe = new RegExp(`<img([^>]*data-user-photo=["']${idx}["'][^>]*)>`, 'gi');
      if (markerRe.test(html)) {
        anyMarkerReplaced = true;
        html = html.replace(markerRe, `<img$1 src="${photo.dataUrl}">`);
      }
    });
    if (!anyMarkerReplaced) {
      const galleryHtml = `<section class="sdl-user-gallery" style="width:min(1100px,92%);margin:32px auto;display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px;">${photos
        .map(
          (p, i) =>
            `<figure style="margin:0;border-radius:14px;overflow:hidden;border:1px solid rgba(255,255,255,0.12);background:rgba(0,0,0,0.2);"><img src="${p.dataUrl}" alt="${safeAlt} photo ${i + 1}" style="width:100%;height:220px;object-fit:cover;display:block;" /></figure>`
        )
        .join('')}</section>`;
      html = html.includes('</main>')
        ? html.replace('</main>', `${galleryHtml}</main>`)
        : `${html}${galleryHtml}`;
    }
  }
  return html;
}

async function fileToCompactDataUrl(file: File, maxDim = 960): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.onload = () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      if (!raw.startsWith('data:image/')) {
        reject(new Error('Selected file is not a supported image.'));
        return;
      }
      if (file.type === 'image/svg+xml' || raw.length < 180_000) {
        resolve(raw);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(raw);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => resolve(raw);
      img.src = raw;
    };
    reader.readAsDataURL(file);
  });
}

function loadHiddenIds(): string[] {
  try {
    const raw = localStorage.getItem(HIDDEN_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function TemplateMiniPreview({ template }: { template: MotionTemplate }) {
  const srcDoc = useMemo(
    () => buildSrcDocPreview(template.html, template.css, '', template.name),
    [template]
  );

  return (
    <div
      className="relative w-full h-48 sm:h-52 overflow-hidden rounded-t-xl border-b border-[var(--border-subtle)]"
      style={{ backgroundColor: template.bgHex }}
    >
      <iframe
        title={`${template.name} preview`}
        srcDoc={srcDoc}
        sandbox=""
        loading="lazy"
        tabIndex={-1}
        className="w-[1024px] h-[640px] border-0 origin-top-left pointer-events-none select-none"
        style={{ transform: 'scale(0.35)' }}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent pointer-events-none" />
    </div>
  );
}

export function MotionSitesTemplateSystem({
  uid,
  health,
  onNavigate,
  onOpenProject,
  onReload,
  onIncrementDownload,
  defaultOpenGallery = true,
}: {
  uid: string;
  health?: ServerHealth | null;
  onNavigate: (id: NavId) => void;
  onOpenProject: (proj: Project, target: 'live-editor' | 'code-editor') => void;
  onReload: () => Promise<void>;
  onIncrementDownload: () => void;
  defaultOpenGallery?: boolean;
}) {
  const [internalTab, setInternalTab] = useState<InternalTab>('gallery');
  const [hiddenIds, setHiddenIds] = useState<string[]>(() => loadHiddenIds());
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [selectedCategory, setSelectedCategory] = useState<MotionTemplateCategory | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Live preview modal
  const [previewTemplate, setPreviewTemplate] = useState<MotionTemplate | null>(null);
  const [previewModalViewport, setPreviewModalViewport] = useState<PreviewViewport>('desktop');

  // Integrated same-screen editing workspace
  const [activeTemplate, setActiveTemplate] = useState<MotionTemplate | null>(null);
  const [businessName, setBusinessName] = useState('');
  const [businessCategory, setBusinessCategory] = useState('');
  const [businessDescription, setBusinessDescription] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [logo, setLogo] = useState<UploadedImage | null>(null);
  const [photos, setPhotos] = useState<UploadedImage[]>([]);
  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [generatedSite, setGeneratedSite] = useState<GeneratedSite | null>(null);
  const [workspaceViewport, setWorkspaceViewport] = useState<PreviewViewport>('desktop');
  const [fullscreenSite, setFullscreenSite] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [sectionVisible, setSectionVisible] = useState(defaultOpenGallery);
  const [showMotionsitesLink, setShowMotionsitesLink] = useState<boolean>(() => {
    try {
      return localStorage.getItem('sdl_show_motionsites_link_v1') !== 'false';
    } catch {
      return true;
    }
  });

  const galleryRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const d = JSON.parse(raw) as Partial<{
          businessName: string;
          businessCategory: string;
          businessDescription: string;
          whatsapp: string;
          contactEmail: string;
          contactPhone: string;
        }>;
        if (d.businessName) setBusinessName(d.businessName);
        if (d.businessCategory) setBusinessCategory(d.businessCategory);
        if (d.businessDescription) setBusinessDescription(d.businessDescription);
        if (d.whatsapp) setWhatsapp(d.whatsapp);
        if (d.contactEmail) setContactEmail(d.contactEmail);
        if (d.contactPhone) setContactPhone(d.contactPhone);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({
          businessName,
          businessCategory,
          businessDescription,
          whatsapp,
          contactEmail,
          contactPhone,
        })
      );
    } catch {
      // ignore storage errors
    }
  }, [businessName, businessCategory, businessDescription, whatsapp, contactEmail, contactPhone]);

  useEffect(() => {
    try {
      localStorage.setItem(HIDDEN_KEY, JSON.stringify(hiddenIds));
    } catch {
      // ignore storage errors
    }
  }, [hiddenIds]);

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return MOTION_TEMPLATES.filter((t) => {
      if (hiddenIds.includes(t.id)) return false;
      if (filterMode === 'popular' && !t.popular) return false;
      if (filterMode === 'latest' && !t.latest) return false;
      if (filterMode === 'free' && !t.isFree) return false;
      if (selectedCategory !== 'All' && t.category !== selectedCategory) return false;
      if (q) {
        return (
          t.name.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.seoKeywords.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [hiddenIds, filterMode, selectedCategory, searchQuery]);

  const selectTemplateForWorkspace = (tpl: MotionTemplate) => {
    setInternalTab('gallery');
    setActiveTemplate(tpl);
    setBusinessCategory((prev) => prev || tpl.category);
    setGeneratedSite(null);
    setPreviewTemplate(null);
    setNotice({
      type: 'info',
      message: `Loaded "${tpl.name}". Enter your business details below and click Generate Website.`,
    });
    setTimeout(() => {
      workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  const handleLogoUpload = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setNotice({ type: 'error', message: 'Please upload a valid image file for your logo.' });
      return;
    }
    try {
      const dataUrl = await fileToCompactDataUrl(file, 420);
      setLogo({ id: `logo_${Date.now()}`, name: file.name, dataUrl });
      setNotice({ type: 'success', message: `Logo "${file.name}" attached.` });
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Logo upload failed.' });
    }
  };

  const handlePhotosUpload = async (files: FileList | File[]) => {
    const incoming = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (incoming.length === 0) {
      setNotice({ type: 'error', message: 'Please select PNG, JPG, or WebP image files.' });
      return;
    }
    const available = Math.max(0, 6 - photos.length);
    if (available === 0) {
      setNotice({ type: 'info', message: 'Maximum 6 photos can be embedded per generated website.' });
      return;
    }
    try {
      const converted: UploadedImage[] = [];
      for (const f of incoming.slice(0, available)) {
        const dataUrl = await fileToCompactDataUrl(f, 840);
        converted.push({ id: `photo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, name: f.name, dataUrl });
      }
      setPhotos((prev) => [...prev, ...converted]);
      setNotice({ type: 'success', message: `Added ${converted.length} business photo${converted.length > 1 ? 's' : ''}.` });
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Photo upload failed.' });
    }
  };

  const handleGenerateWebsite = async () => {
    if (!activeTemplate) {
      setNotice({ type: 'error', message: 'Please select a free template from the gallery first.' });
      return;
    }
    if (!businessName.trim()) {
      setNotice({ type: 'error', message: 'Please enter your Business Name.' });
      return;
    }
    if (businessDescription.trim().length < 10) {
      setNotice({ type: 'error', message: 'Please enter a Business Description (at least 10 characters).' });
      return;
    }
    if (health && !health.geminiConfigured) {
      setNotice({
        type: 'info',
        message: 'Gemini AI API key is not configured on the server yet. Add GEMINI_API_KEY in Settings > Secrets to run automatic AI customization.',
      });
      return;
    }

    setGenerating(true);
    setNotice(null);
    try {
      const res = await fetch('/api/ai/customize-template', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          templateName: activeTemplate.name,
          templateCategory: activeTemplate.category,
          templateHtml: activeTemplate.html,
          templateCss: activeTemplate.css,
          templateJs: activeTemplate.js,
          businessName: businessName.trim(),
          businessCategory: businessCategory.trim() || activeTemplate.category,
          businessDescription: businessDescription.trim(),
          whatsapp: whatsapp.trim(),
          contactEmail: contactEmail.trim(),
          contactPhone: contactPhone.trim(),
          hasLogo: Boolean(logo),
          photoCount: photos.length,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.result) {
        setNotice({
          type: res.status === 503 ? 'info' : 'error',
          message: data.error || 'Could not generate customized website.',
        });
        return;
      }

      const finalHtml = injectUploadedAssets(
        String(data.result.html || ''),
        businessName.trim(),
        logo,
        photos
      );

      setGeneratedSite({
        title: String(data.result.title || businessName.trim()),
        summary: String(data.result.summary || 'Customized automatically with Gemini AI.'),
        seoTitle: String(data.result.seoTitle || businessName.trim()),
        seoDescription: String(data.result.seoDescription || businessDescription.trim().slice(0, 155)),
        seoKeywords: String(data.result.seoKeywords || activeTemplate.seoKeywords),
        html: finalHtml,
        css: String(data.result.css || activeTemplate.css),
        js: String(data.result.js || activeTemplate.js),
        savedProjectId: generatedSite?.savedProjectId,
      });
      setNotice({
        type: 'success',
        message: `Generated custom website for "${businessName.trim()}" using real Gemini AI. Preview, save, download HTML/ZIP, or publish below.`,
      });
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'AI generation failed.' });
    } finally {
      setGenerating(false);
    }
  };

  const activeSitePayload = generatedSite
    ? {
        title: generatedSite.title,
        seoTitle: generatedSite.seoTitle,
        seoDescription: generatedSite.seoDescription,
        seoKeywords: generatedSite.seoKeywords,
        html: generatedSite.html,
        css: generatedSite.css,
        js: generatedSite.js,
      }
    : activeTemplate
    ? {
        title: businessName.trim() || activeTemplate.name,
        seoTitle: businessName.trim() ? `${businessName.trim()} — Official Website` : activeTemplate.name,
        seoDescription: businessDescription.trim() || activeTemplate.description,
        seoKeywords: activeTemplate.seoKeywords,
        html: injectUploadedAssets(activeTemplate.html, businessName.trim() || activeTemplate.name, logo, photos),
        css: activeTemplate.css,
        js: activeTemplate.js,
      }
    : null;

  const activeSrcDoc = useMemo(() => {
    if (!activeSitePayload) return '';
    return buildSrcDocPreview(
      activeSitePayload.html,
      activeSitePayload.css,
      activeSitePayload.js,
      activeSitePayload.title
    );
  }, [activeSitePayload]);

  const handleSaveProject = async (status: 'draft' | 'published' = 'draft'): Promise<Project | null> => {
    if (!activeSitePayload || !activeTemplate) return null;
    setSaving(true);
    setNotice(null);
    try {
      const payload = {
        name: activeSitePayload.title.slice(0, 120),
        businessName: (businessName.trim() || activeSitePayload.title).slice(0, 120),
        category: (businessCategory.trim() || activeTemplate.category).slice(0, 60),
        description: (businessDescription.trim() || activeTemplate.description).slice(0, 1200),
        theme: activeTemplate.name.slice(0, 60),
        pages: activeTemplate.pages,
        html: activeSitePayload.html,
        css: activeSitePayload.css,
        js: activeSitePayload.js,
        status,
        whatsapp: whatsapp.trim(),
        contactEmail: contactEmail.trim(),
        contactPhone: contactPhone.trim(),
        seoTitle: activeSitePayload.seoTitle,
        seoDescription: activeSitePayload.seoDescription,
        seoKeywords: activeSitePayload.seoKeywords,
      };
      let projectId = generatedSite?.savedProjectId;
      if (projectId) {
        await updateProject(projectId, payload);
      } else {
        projectId = await createProject(uid, payload);
        if (generatedSite) {
          setGeneratedSite((prev) => (prev ? { ...prev, savedProjectId: projectId } : prev));
        }
      }
      await onReload();
      const savedObj: Project = {
        id: projectId,
        ownerId: uid,
        ...payload,
      };
      setNotice({
        type: 'success',
        message:
          status === 'published'
            ? `Saved "${payload.name}" as Ready to Publish. Connect a custom domain in Domain & Hosting to go live.`
            : `Saved "${payload.name}" to My Website Projects.`,
      });
      return savedObj;
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Could not save project.' });
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadHtml = () => {
    if (!activeSitePayload) return;
    const slug = activeSitePayload.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'website';
    downloadTextFile(buildInlineStandaloneHtml(activeSitePayload), `${slug}-index.html`, 'text/html;charset=utf-8');
    onIncrementDownload();
    setNotice({ type: 'success', message: `Downloaded standalone ${slug}-index.html (works offline with CSS & JS included).` });
  };

  const handleDownloadZip = async () => {
    if (!activeSitePayload || !activeTemplate) return;
    await downloadProjectZip({
      id: generatedSite?.savedProjectId || 'template-export',
      ownerId: uid,
      name: activeSitePayload.title,
      businessName: businessName.trim() || activeSitePayload.title,
      category: businessCategory.trim() || activeTemplate.category,
      description: businessDescription.trim() || activeTemplate.description,
      pages: activeTemplate.pages,
      html: activeSitePayload.html,
      css: activeSitePayload.css,
      js: activeSitePayload.js,
      status: 'draft',
      seoTitle: activeSitePayload.seoTitle,
      seoDescription: activeSitePayload.seoDescription,
      seoKeywords: activeSitePayload.seoKeywords,
    });
    onIncrementDownload();
    setNotice({ type: 'success', message: 'Downloaded complete website ZIP package with SEO files.' });
  };

  const handlePublish = async () => {
    const saved = await handleSaveProject('published');
    if (saved) {
      onNavigate('hosting');
    }
  };

  const handleEditInLiveEditor = async () => {
    const saved = await handleSaveProject('draft');
    if (saved) {
      onOpenProject(saved, 'live-editor');
    }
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
            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-500 px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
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
        </span>
      );
    }
    return (
      <button
        type="button"
        onClick={() => setConfirmDeleteId(id)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/45 bg-rose-950/35 px-2.5 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-900/55 cursor-pointer whitespace-nowrap shrink-0"
      >
        <Trash2 className="w-3.5 h-3.5" />
        {label}
      </button>
    );
  };

  const viewportWidthCls = (vp: PreviewViewport) =>
    vp === 'mobile' ? 'max-w-[390px]' : vp === 'tablet' ? 'max-w-[768px]' : 'w-full';

  if (!sectionVisible) {
    return (
      <Panel className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
          <Sparkles className="w-4 h-4 text-[var(--accent-gold)]" />
          <span>MotionSites Free Template System is hidden.</span>
        </div>
        <GoldButton onClick={() => setSectionVisible(true)}>Restore Templates</GoldButton>
      </Panel>
    );
  }

  return (
    <section className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] overflow-hidden">
      {/* Integrated 3-Zone Top Navigation Bar */}
      <header className="flex flex-wrap items-center justify-between gap-4 px-5 sm:px-7 py-4 bg-[var(--bg-sidebar)] border-b border-[var(--border-subtle)]">
        <button
          type="button"
          onClick={() => setInternalTab('gallery')}
          className="inline-flex items-center gap-2 font-display text-sm sm:text-base font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Code2 className="w-4 h-4 text-[var(--accent-gold)]" />
          <span>Software Developer Lakshmi</span>
        </button>

        <nav className="flex flex-wrap items-center gap-5 text-xs sm:text-sm font-medium text-[var(--text-secondary)]">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => {
              setInternalTab('gallery');
              galleryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              internalTab === 'gallery' ? 'text-[var(--accent-gold)] underline underline-offset-4' : 'hover:text-[var(--text-primary)]'
            }`}
          >
            Free Templates
          </button>
          <button
            type="button"
            onClick={() => onNavigate('ai-generator')}
            className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            AI Generator
          </button>
          <button
            type="button"
            onClick={() => onNavigate('projects')}
            className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            My Websites
          </button>
          <button
            type="button"
            onClick={() => setInternalTab('pricing')}
            className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              internalTab === 'pricing' ? 'text-[var(--accent-gold)] underline underline-offset-4' : 'hover:text-[var(--text-primary)]'
            }`}
          >
            Pricing
          </button>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <GoldButton
            onClick={() => {
              setInternalTab('gallery');
              galleryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className="!px-4 !py-2 !min-h-[38px] !text-xs whitespace-nowrap"
          >
            Start Creating Free
          </GoldButton>
          {renderDeleteBtn('hide-motionsites', () => {
            setActiveTemplate(null);
            setGeneratedSite(null);
            setSectionVisible(false);
          })}
        </div>
      </header>

      <div className="p-5 sm:p-8 space-y-8">
        {notice && <NoticeBanner type={notice.type} message={notice.message} onClose={() => setNotice(null)} />}

        {/* Hero Section */}
        <div className="text-center max-w-3xl mx-auto space-y-4 py-4">
          <h2 className="font-serif text-3xl sm:text-5xl font-semibold tracking-tight leading-[1.08] text-[var(--text-primary)] [text-wrap:balance]">
            Unlock Your AI Design Superpowers
          </h2>
          <p className="text-sm sm:text-base text-[var(--text-secondary)] max-w-xl mx-auto leading-relaxed">
            Build beautiful professional websites automatically. Pick any free template below, add your business details, and customize it with real AI right inside your dashboard.
          </p>
          <div className="flex flex-wrap justify-center items-center gap-3 pt-2">
            <GoldButton
              onClick={() => {
                setInternalTab('gallery');
                galleryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className="!px-6 !py-3 !min-h-[46px]"
            >
              Start Creating Free
              <ArrowRight className="w-4 h-4" />
            </GoldButton>
            {showMotionsitesLink ? (
              <div className="inline-flex flex-wrap items-center justify-center gap-2">
                <a
                  href="https://motionsites.ai/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-lg border border-[var(--accent-gold)]/55 bg-[var(--bg-elevated)] text-sm font-semibold text-[var(--accent-gold)] hover:border-[var(--accent-gold)] transition-colors whitespace-nowrap"
                >
                  Open MotionSites.ai
                  <ExternalLink className="w-4 h-4" />
                </a>
                {renderDeleteBtn('del-motionsites-link', () => {
                  setShowMotionsitesLink(false);
                  try {
                    localStorage.setItem('sdl_show_motionsites_link_v1', 'false');
                  } catch {
                    // ignore
                  }
                  setNotice({ type: 'info', message: 'Removed MotionSites.ai shortcut button.' });
                })}
              </div>
            ) : (
              <SubtleButton
                onClick={() => {
                  setShowMotionsitesLink(true);
                  try {
                    localStorage.setItem('sdl_show_motionsites_link_v1', 'true');
                  } catch {
                    // ignore
                  }
                }}
                className="!min-h-[46px]"
              >
                Restore MotionSites.ai Link
              </SubtleButton>
            )}
          </div>
        </div>

        {/* Pricing Tab (Same Screen) */}
        {internalTab === 'pricing' && (
          <div className="grid md:grid-cols-3 gap-5">
            {[
              {
                name: 'Free Starter',
                audience: 'For every template visitor',
                price: '₹0',
                cadence: 'Forever free',
                points: [
                  'All 10 free standalone website templates',
                  'Real AI automatic content customization',
                  'Desktop, Tablet & Mobile live preview',
                  'Download standalone index.html & full ZIP',
                ],
                cta: 'Start Creating Free',
                action: () => setInternalTab('gallery'),
              },
              {
                name: 'Business Setup',
                audience: 'For local brands launching online',
                price: 'Custom',
                cadence: 'Direct handover quote',
                points: [
                  'Custom domain & SSL certificate setup',
                  'Google Search Console & sitemap submission',
                  'Google Business Profile local Maps setup',
                  'WhatsApp lead & inquiry integration',
                ],
                cta: 'Manage Client Deliveries',
                action: () => onNavigate('customers'),
              },
              {
                name: 'Mobile App Upgrade',
                audience: 'For Android Play Store releases',
                price: 'Custom',
                cadence: 'One-time Android build',
                points: [
                  'Android Studio Kotlin WebView starter ZIP',
                  'App icon, splash screen & offline fallback',
                  'Play Store checklist & manual stage tracker',
                  'Direct email delivery logs',
                ],
                cta: 'Open Android App Builder',
                action: () => onNavigate('android'),
              },
            ].map((plan) => (
              <div
                key={plan.name}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-2">
                  <div className="text-xs text-[var(--text-muted)]">{plan.audience}</div>
                  <h3 className="text-xl font-semibold text-[var(--text-primary)]">{plan.name}</h3>
                  <div className="pt-1">
                    <span className="text-3xl font-bold tabular-nums text-[var(--accent-gold)]">{plan.price}</span>
                    <span className="text-xs text-[var(--text-muted)] ml-2">{plan.cadence}</span>
                  </div>
                  <ul className="pt-3 space-y-2 text-xs text-[var(--text-secondary)]">
                    {plan.points.map((pt) => (
                      <li key={pt} className="flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <SubtleButton onClick={plan.action} className="w-full justify-center">
                  {plan.cta}
                </SubtleButton>
              </div>
            ))}
          </div>
        )}

        {/* Upload / Drag & Drop Template Files + Prompt Paste + Live Preview Studio */}
        {internalTab === 'gallery' && (
          <TemplateUploadPromptStudio
            uid={uid}
            health={health}
            onOpenProject={onOpenProject}
            onReload={onReload}
            onIncrementDownload={onIncrementDownload}
          />
        )}

        {/* Integrated Same-Screen Template Editing & AI Generation Workspace */}
        {activeTemplate && internalTab === 'gallery' && (
          <div
            ref={workspaceRef}
            className="rounded-xl border border-[var(--accent-gold)]/55 bg-[var(--bg-canvas)] p-5 sm:p-6 space-y-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
              <div>
                <div className="text-xs text-[var(--accent-gold)] font-medium">
                  Active Template · {activeTemplate.category} · FREE
                </div>
                <h3 className="text-xl font-semibold text-[var(--text-primary)] mt-0.5">
                  Customize {activeTemplate.name}
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  Enter your business details below and click Generate Website. Real Gemini AI replaces demo content automatically.
                </p>
              </div>
              {renderDeleteBtn(
                'close-workspace',
                () => {
                  setActiveTemplate(null);
                  setGeneratedSite(null);
                  setLogo(null);
                  setPhotos([]);
                  setNotice({ type: 'info', message: 'Closed template editing workspace.' });
                },
                'Delete Workspace'
              )}
            </div>

            <div className="grid lg:grid-cols-12 gap-6 items-start">
              {/* Left: Business Inputs & Media Uploads */}
              <div className="lg:col-span-5 space-y-4">
                <div>
                  <FieldLabel htmlFor="mt-biz-name">Business Name *</FieldLabel>
                  <input
                    id="mt-biz-name"
                    className={inputCls}
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="e.g. Sri Lakshmi Royal Silks"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="mt-biz-cat">Business Category *</FieldLabel>
                  <input
                    id="mt-biz-cat"
                    className={inputCls}
                    value={businessCategory}
                    onChange={(e) => setBusinessCategory(e.target.value)}
                    placeholder={activeTemplate.defaultBusinessHint}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="mt-biz-desc">Business Description *</FieldLabel>
                  <textarea
                    id="mt-biz-desc"
                    rows={3}
                    className={inputCls}
                    value={businessDescription}
                    onChange={(e) => setBusinessDescription(e.target.value)}
                    placeholder="Describe your products, services, city, opening hours, and key selling points..."
                  />
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <FieldLabel htmlFor="mt-whatsapp">WhatsApp Number</FieldLabel>
                    <input
                      id="mt-whatsapp"
                      className={inputCls}
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(e.target.value)}
                      placeholder="+91 9876543210"
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="mt-phone">Phone Number</FieldLabel>
                    <input
                      id="mt-phone"
                      className={inputCls}
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      placeholder="+91 9876543210"
                    />
                  </div>
                </div>
                <div>
                  <FieldLabel htmlFor="mt-email">Contact Email</FieldLabel>
                  <input
                    id="mt-email"
                    type="email"
                    className={inputCls}
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="hello@yourbusiness.com"
                  />
                </div>

                {/* Business Logo Upload */}
                <div className="space-y-2">
                  <FieldLabel>Business Logo (Optional)</FieldLabel>
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      void handleLogoUpload(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                  {logo ? (
                    <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={logo.dataUrl}
                          alt="Uploaded logo"
                          className="w-9 h-9 rounded object-contain bg-black/20 shrink-0"
                        />
                        <span className="text-xs text-[var(--text-primary)] truncate">{logo.name}</span>
                      </div>
                      {renderDeleteBtn('del-logo', () => setLogo(null))}
                    </div>
                  ) : (
                    <SubtleButton
                      onClick={() => logoInputRef.current?.click()}
                      className="w-full justify-center"
                    >
                      <Upload className="w-4 h-4" />
                      Browse Logo File
                    </SubtleButton>
                  )}
                </div>

                {/* Business Photos Drag & Drop / Browse */}
                <div className="space-y-2">
                  <FieldLabel>Business Photos (Up to 6 · Drag &amp; Drop or Browse)</FieldLabel>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files) void handlePhotosUpload(e.target.files);
                      e.target.value = '';
                    }}
                  />
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDraggingPhoto(true);
                    }}
                    onDragLeave={() => setIsDraggingPhoto(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDraggingPhoto(false);
                      if (e.dataTransfer.files?.length) void handlePhotosUpload(e.dataTransfer.files);
                    }}
                    onClick={() => photoInputRef.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') photoInputRef.current?.click();
                    }}
                    className={`rounded-xl border border-dashed p-4 text-center cursor-pointer transition-colors ${
                      isDraggingPhoto
                        ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-soft)]'
                        : 'border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent-gold)]/60'
                    }`}
                  >
                    <ImageIcon className="w-5 h-5 text-[var(--accent-gold)] mx-auto mb-1" />
                    <p className="text-xs text-[var(--text-secondary)]">
                      Tap to browse photos or drag &amp; drop images here
                    </p>
                  </div>
                  {photos.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {photos.map((p) => (
                        <div key={p.id} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 space-y-1.5">
                          <img
                            src={p.dataUrl}
                            alt={p.name}
                            className="w-full h-16 object-cover rounded"
                          />
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] text-[var(--text-muted)] truncate">{p.name}</span>
                            <button
                              type="button"
                              onClick={() => setPhotos((prev) => prev.filter((item) => item.id !== p.id))}
                              className="inline-flex items-center gap-0.5 text-[10px] text-rose-300 hover:text-rose-200 cursor-pointer shrink-0"
                              aria-label={`Delete ${p.name}`}
                            >
                              <Trash2 className="w-3 h-3" />
                              Del
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <GoldButton
                  onClick={() => void handleGenerateWebsite()}
                  disabled={generating}
                  className="w-full justify-center !min-h-[46px]"
                >
                  {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  {generating ? 'Generating with Gemini AI…' : 'Generate Website'}
                </GoldButton>
              </div>

              {/* Right: Same-Screen Live Preview & Actions */}
              <div className="lg:col-span-7 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                    {(
                      [
                        { id: 'desktop', icon: Monitor, label: 'Desktop' },
                        { id: 'tablet', icon: Tablet, label: 'Tablet' },
                        { id: 'mobile', icon: Smartphone, label: 'Mobile' },
                      ] as const
                    ).map(({ id, icon: Icon, label }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setWorkspaceViewport(id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                          workspaceViewport === id
                            ? 'bg-[var(--accent-gold)] text-[var(--accent-gold-text)]'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setFullscreenSite(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    Full Screen
                  </button>
                </div>

                <div className="rounded-xl border border-[var(--border-subtle)] bg-black/40 p-2 sm:p-3 flex justify-center overflow-hidden">
                  <div className={`${viewportWidthCls(workspaceViewport)} transition-all duration-200 rounded-lg overflow-hidden bg-white shadow-lg`}>
                    <iframe
                      title="Live customized website preview"
                      srcDoc={activeSrcDoc}
                      sandbox="allow-scripts allow-forms"
                      className="w-full h-[460px] sm:h-[520px] border-0 bg-white"
                    />
                  </div>
                </div>

                {generatedSite && (
                  <p className="text-xs text-emerald-300 leading-relaxed">
                    <strong>AI Customized:</strong> {generatedSite.summary}
                  </p>
                )}

                {/* Action Bar matching Requirement #4 */}
                <div className="flex flex-wrap gap-2 pt-1">
                  <SubtleButton onClick={() => void handleEditInLiveEditor()} disabled={saving}>
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    Edit Website
                  </SubtleButton>
                  <SubtleButton onClick={() => void handleGenerateWebsite()} disabled={generating}>
                    <RefreshCw className={`w-3.5 h-3.5 ${generating ? 'animate-spin' : ''}`} />
                    Regenerate
                  </SubtleButton>
                  <SubtleButton onClick={() => void handleSaveProject('draft')} disabled={saving}>
                    <Save className="w-3.5 h-3.5" />
                    {saving ? 'Saving…' : 'Save Project'}
                  </SubtleButton>
                  <SubtleButton onClick={handleDownloadHtml}>
                    <Download className="w-3.5 h-3.5" />
                    Download index.html
                  </SubtleButton>
                  <SubtleButton onClick={() => void handleDownloadZip()}>
                    <FolderArchive className="w-3.5 h-3.5" />
                    Download ZIP
                  </SubtleButton>
                  <GoldButton onClick={() => void handlePublish()} disabled={saving}>
                    <Globe className="w-3.5 h-3.5" />
                    Publish Website
                  </GoldButton>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Free Template Gallery */}
        {internalTab === 'gallery' && (
          <div ref={galleryRef} className="space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'all', label: 'All Templates' },
                    { id: 'free', label: 'FREE' },
                    { id: 'popular', label: 'Popular' },
                    { id: 'latest', label: 'Latest' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilterMode(f.id)}
                    className={`px-3 py-2 min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      filterMode === f.id
                        ? 'bg-[var(--accent-gold)] text-[var(--accent-gold-text)]'
                        : 'bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
                {hiddenIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setHiddenIds([])}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs text-[#fde047] hover:border-[var(--accent-gold)] cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restore Hidden ({hiddenIds.length})
                  </button>
                )}
              </div>

              <div className="relative w-full md:w-72">
                <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search templates..."
                  className={`${inputCls} pl-9`}
                  aria-label="Search free templates"
                />
              </div>
            </div>

            {/* Horizontal Category Filter Bar */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedCategory('All')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  selectedCategory === 'All'
                    ? 'bg-[var(--accent-gold-soft)] text-[#fde047] border border-[var(--accent-gold)]/55'
                    : 'bg-[var(--bg-canvas)] text-[var(--text-secondary)] border border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                }`}
              >
                All Categories
              </button>
              {MOTION_TEMPLATE_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    selectedCategory === cat
                      ? 'bg-[var(--accent-gold-soft)] text-[#fde047] border border-[var(--accent-gold)]/55'
                      : 'bg-[var(--bg-canvas)] text-[var(--text-secondary)] border border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Responsive Real Live-Preview Template Grid */}
            {filteredTemplates.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] py-12 px-4 text-center space-y-3">
                <p className="text-sm font-semibold text-[var(--text-primary)]">No matching templates found</p>
                <p className="text-xs text-[var(--text-secondary)]">Clear your search filter or restore hidden templates to browse all 10 free designs.</p>
                <SubtleButton
                  onClick={() => {
                    setFilterMode('all');
                    setSelectedCategory('All');
                    setSearchQuery('');
                    setHiddenIds([]);
                  }}
                >
                  Show All Free Templates
                </SubtleButton>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredTemplates.map((tpl) => (
                  <article
                    key={tpl.id}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] overflow-hidden flex flex-col justify-between transition-colors hover:border-[var(--accent-gold)]/55"
                  >
                    <div>
                      <TemplateMiniPreview template={tpl} />
                      <div className="p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                          <span>{tpl.category}</span>
                          <span className="font-semibold text-emerald-400">FREE</span>
                        </div>
                        <h3 className="text-base font-semibold text-[var(--text-primary)]">{tpl.name}</h3>
                        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{tpl.description}</p>
                      </div>
                    </div>
                    <div className="p-4 pt-0 flex flex-wrap items-center gap-2">
                      <SubtleButton
                        onClick={() => {
                          setPreviewModalViewport('desktop');
                          setPreviewTemplate(tpl);
                        }}
                        className="flex-1 justify-center !min-h-[40px] !text-xs"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Live Preview
                      </SubtleButton>
                      <GoldButton
                        onClick={() => selectTemplateForWorkspace(tpl)}
                        className="flex-1 justify-center !min-h-[40px] !text-xs"
                      >
                        <Wand2 className="w-3.5 h-3.5" />
                        Use Template
                      </GoldButton>
                      <div className="w-full flex justify-end pt-1">
                        {renderDeleteBtn(`tpl-${tpl.id}`, () => {
                          setHiddenIds((prev) => [...prev, tpl.id]);
                          if (activeTemplate?.id === tpl.id) setActiveTemplate(null);
                          setNotice({ type: 'info', message: `Removed "${tpl.name}" from gallery view. Use Restore Hidden anytime.` });
                        })}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Full-Screen Live Template Preview Modal */}
      {previewTemplate && (
        <div className="fixed inset-0 z-50 bg-black/85 flex flex-col p-3 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
            <div>
              <div className="text-xs text-[var(--accent-gold)]">FREE · {previewTemplate.category}</div>
              <h3 className="text-base sm:text-lg font-semibold text-white">{previewTemplate.name}</h3>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(['desktop', 'tablet', 'mobile'] as const).map((vp) => (
                <button
                  key={vp}
                  type="button"
                  onClick={() => setPreviewModalViewport(vp)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize cursor-pointer ${
                    previewModalViewport === vp
                      ? 'bg-[var(--accent-gold)] text-[var(--accent-gold-text)]'
                      : 'bg-white/10 text-white hover:bg-white/20'
                  }`}
                >
                  {vp}
                </button>
              ))}
              <GoldButton onClick={() => selectTemplateForWorkspace(previewTemplate)}>
                Use Template
              </GoldButton>
              <button
                type="button"
                onClick={() => setPreviewTemplate(null)}
                className="p-2 rounded-lg bg-white/10 text-white hover:bg-white/20 cursor-pointer"
                aria-label="Close live preview"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
          <div className="flex-1 min-h-0 flex justify-center overflow-auto">
            <div className={`${viewportWidthCls(previewModalViewport)} h-full rounded-xl overflow-hidden bg-white shadow-2xl`}>
              <iframe
                title={`${previewTemplate.name} fullscreen preview`}
                srcDoc={buildSrcDocPreview(previewTemplate.html, previewTemplate.css, previewTemplate.js, previewTemplate.name)}
                sandbox="allow-scripts allow-forms"
                className="w-full h-full border-0 bg-white"
              />
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Active Workspace Preview Modal */}
      {fullscreenSite && activeSitePayload && (
        <div className="fixed inset-0 z-50 bg-black/85 flex flex-col p-3 sm:p-5">
          <div className="flex items-center justify-between gap-3 pb-3">
            <h3 className="text-base font-semibold text-white truncate">{activeSitePayload.title} — Full Preview</h3>
            <button
              type="button"
              onClick={() => setFullscreenSite(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 text-white text-xs hover:bg-white/20 cursor-pointer"
            >
              <X className="w-4 h-4" />
              Close
            </button>
          </div>
          <div className="flex-1 min-h-0 rounded-xl overflow-hidden bg-white">
            <iframe
              title="Fullscreen customized website preview"
              srcDoc={activeSrcDoc}
              sandbox="allow-scripts allow-forms"
              className="w-full h-full border-0 bg-white"
            />
          </div>
        </div>
      )}
    </section>
  );
}
