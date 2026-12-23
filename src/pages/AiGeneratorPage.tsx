import React, { useRef, useState, type DragEvent } from 'react';
import JSZip from 'jszip';
import {
  CloudUpload,
  FolderOpen,
  Image as ImageIcon,
  Sparkles,
  RotateCw,
  Save,
  Edit3,
  Download,
  Loader2,
  Trash2,
  Check,
  Wand2,
  FileCode2,
  Monitor,
  Smartphone,
} from 'lucide-react';
import { Panel, GoldButton, SubtleButton, FieldLabel, NoticeBanner, inputCls } from '../components/ui';
import { buildSrcDocPreview, downloadProjectZip } from '../lib/zipExport';
import { createProject } from '../lib/firestoreService';
import type { Language, Project, ServerHealth } from '../types';

const CATEGORIES = [
  "Men's Fashion Shop",
  'Business Website',
  'Restaurant & Dining',
  'Ecommerce Store',
  'Portfolio & Studio',
  'Company & Agency',
  'Education Academy',
  'Healthcare Clinic',
  'Beauty & Salon',
  'Real Estate',
];

const LANGUAGES: { value: string; label: string; apiLang: Language }[] = [
  { value: 'en', label: 'English', apiLang: 'en' },
  { value: 'bilingual', label: 'Telugu & English Bilingual', apiLang: 'te' },
  { value: 'te', label: 'Telugu', apiLang: 'te' },
];

const BRAND_TONES = [
  'Luxury & Professional',
  'Warm & Welcoming',
  'Modern & Bold',
  'Minimal & Clean',
  'Friendly & Local',
];

interface UploadedAsset {
  id: string;
  name: string;
  kind: 'code' | 'image' | 'screenshot' | 'other';
  size: number;
  textContent?: string;
  previewUrl?: string;
}

interface AiResult {
  title: string;
  summary: string;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  html: string;
  css: string;
  js: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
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
          <Check className="w-3.5 h-3.5" />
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

export function AiGeneratorPage({
  uid,
  lang,
  health,
  onCreated,
  onOpenEditor,
}: {
  uid: string;
  lang: Language;
  health: ServerHealth | null;
  onCreated: (project: Project) => void;
  onOpenEditor: (project: Project) => void;
}) {
  // Uploads state
  const [uploads, setUploads] = useState<UploadedAsset[]>([]);
  const [dragActive, setDragActive] = useState(false);

  // Prompt mode state
  const [promptMode, setPromptMode] = useState<'generate' | 'improve'>('generate');
  const [prompt, setPrompt] = useState('');

  // Blueprint state
  const [businessName, setBusinessName] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [siteLang, setSiteLang] = useState<string>(lang === 'te' ? 'bilingual' : 'en');
  const [tone, setTone] = useState(BRAND_TONES[0]);
  const [cityArea, setCityArea] = useState('');
  const [offerings, setOfferings] = useState('');

  // Execution & preview state
  const [loadingSource, setLoadingSource] = useState<'prompt' | 'blueprint' | null>(null);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<AiResult | null>(null);
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  const filesInputRef = useRef<HTMLInputElement>(null);
  const screenshotInputRef = useRef<HTMLInputElement>(null);

  const ingestFiles = async (fileList: FileList | File[], isScreenshot = false) => {
    const incoming = Array.from(fileList).slice(0, 20);
    if (incoming.length === 0) return;

    const added: UploadedAsset[] = [];
    for (const file of incoming) {
      if (file.size > 5 * 1024 * 1024) {
        setNotice({ type: 'error', message: `"${file.name}" exceeds the 5 MB limit and was skipped.` });
        continue;
      }

      const lower = file.name.toLowerCase();
      if (lower.endsWith('.zip')) {
        try {
          const zip = await JSZip.loadAsync(file);
          const entries = Object.values(zip.files).filter((f) => !f.dir).slice(0, 12);
          for (const entry of entries) {
            const entryLower = entry.name.toLowerCase();
            if (/\.(html?|css|js|txt|json|xml|md)$/.test(entryLower)) {
              const text = await entry.async('string');
              added.push({
                id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                name: entry.name,
                kind: 'code',
                size: text.length,
                textContent: text.slice(0, 12000),
              });
            }
          }
        } catch {
          setNotice({ type: 'error', message: `Could not extract ZIP archive "${file.name}".` });
        }
        continue;
      }

      if (/\.(html?|css|js|json|xml|txt|md)$/.test(lower)) {
        const text = await file.text();
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          kind: 'code',
          size: file.size,
          textContent: text.slice(0, 12000),
        });
      } else if (file.type.startsWith('image/')) {
        const previewUrl = await new Promise<string | undefined>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : undefined);
          reader.onerror = () => resolve(undefined);
          reader.readAsDataURL(file);
        });
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          kind: isScreenshot ? 'screenshot' : 'image',
          size: file.size,
          previewUrl,
        });
      } else {
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          kind: 'other',
          size: file.size,
        });
      }
    }

    if (added.length > 0) {
      setUploads((prev) => [...prev, ...added].slice(0, 25));
      setNotice({
        type: 'success',
        message: `Added ${added.length} file${added.length === 1 ? '' : 's'} for AI context.`,
      });
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files?.length) {
      void ingestFiles(e.dataTransfer.files, false);
    }
  };

  const callGenerateApi = async (
    source: 'prompt' | 'blueprint',
    combinedPrompt: string,
    targetType: string,
    targetBrand: string,
    apiLang: Language
  ) => {
    setNotice(null);
    if (health && !health.geminiConfigured) {
      setNotice({
        type: 'info',
        message: 'Server AI key is not configured yet. Add GEMINI_API_KEY in Settings > Secrets to generate websites with Gemini AI.',
      });
      return;
    }

    setLoadingSource(source);
    try {
      const res = await fetch('/api/ai/generate-website', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: combinedPrompt,
          websiteType: targetType,
          brandName: targetBrand,
          language: apiLang,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.result) {
        setNotice({
          type: res.status === 503 ? 'info' : 'error',
          message: data.error || 'AI generation failed. Check server API configuration.',
        });
        return;
      }
      setResult(data.result);
      setNotice({ type: 'success', message: 'Website generated successfully using Gemini AI.' });
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Network error calling AI endpoint.',
      });
    } finally {
      setLoadingSource(null);
    }
  };

  const handlePromptGenerate = async () => {
    if (prompt.trim().length < 5) {
      setNotice({
        type: 'error',
        message: 'Please describe the website you want to build or upgrade (at least 5 characters).',
      });
      return;
    }

    const codeFiles = uploads.filter((u) => u.kind === 'code' && u.textContent);
    const imageFiles = uploads.filter((u) => u.kind === 'image' || u.kind === 'screenshot');
    const contextChunks: string[] = [prompt.trim()];

    if (promptMode === 'improve' && codeFiles.length > 0) {
      contextChunks.push('\nImprove and modernize the following uploaded website source files:');
      for (const f of codeFiles.slice(0, 3)) {
        contextChunks.push(`\n--- ${f.name} ---\n${f.textContent?.slice(0, 3500)}`);
      }
    } else if (uploads.length > 0) {
      contextChunks.push(`\nReference assets attached: ${uploads.map((u) => u.name).join(', ')}`);
    }

    if (imageFiles.length > 0) {
      contextChunks.push(
        `\nUser also provided ${imageFiles.length} visual reference/image file(s): ${imageFiles.map((f) => f.name).join(', ')}.`
      );
    }

    const apiLang = LANGUAGES.find((l) => l.value === siteLang)?.apiLang || lang;
    await callGenerateApi('prompt', contextChunks.join('\n'), category, businessName.trim(), apiLang);
  };

  const handleBlueprintGenerate = async () => {
    if (!businessName.trim()) {
      setNotice({ type: 'error', message: 'Enter a Business Name before generating the complete website.' });
      return;
    }
    const langEntry = LANGUAGES.find((l) => l.value === siteLang) || LANGUAGES[0];
    const parts = [
      `Create a complete, tailored ${category} website for "${businessName.trim()}".`,
      `Language preference: ${langEntry.label}.`,
      `Brand voice & tone: ${tone}.`,
      cityArea.trim() ? `City / Service Area: ${cityArea.trim()}.` : '',
      offerings.trim() ? `Products / Offerings: ${offerings.trim()}.` : '',
      'Include hero banner, key highlights, offerings/pricing cards, customer testimonials, FAQs, contact form, WhatsApp CTA, and footer.',
    ].filter(Boolean);

    await callGenerateApi('blueprint', parts.join(' '), category, businessName.trim(), langEntry.apiLang);
  };

  const handleSave = async (openAfter = false) => {
    if (!result) return;
    setSaving(true);
    setNotice(null);
    try {
      const payload = {
        name: result.title || businessName.trim() || category,
        businessName: businessName.trim() || result.title,
        category,
        description: result.summary,
        theme: 'AI Generated',
        pages: ['Home', 'Services', 'About', 'Contact'],
        html: result.html,
        css: result.css,
        js: result.js,
        status: 'draft' as const,
        seoTitle: result.seoTitle,
        seoDescription: result.seoDescription,
        seoKeywords: result.seoKeywords,
      };
      const id = await createProject(uid, payload);
      const saved: Project = { id, ownerId: uid, ...payload };
      onCreated(saved);
      setNotice({ type: 'success', message: 'Saved AI-generated website to My Projects.' });
      if (openAfter) onOpenEditor(saved);
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Failed to save generated project.' });
    } finally {
      setSaving(false);
    }
  };

  const handleClearAll = () => {
    setUploads([]);
    setPrompt('');
    setPromptMode('generate');
    setBusinessName('');
    setCityArea('');
    setOfferings('');
    setResult(null);
    setNotice({ type: 'info', message: 'Cleared uploads, prompt, blueprint form, and preview.' });
  };

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      {/* Header matching Screenshot */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
        <div className="space-y-1.5 min-w-0">
          <h1 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[var(--text-primary)]">
            AI Website Generator
          </h1>
          <p className="text-sm text-[var(--text-secondary)] max-w-2xl leading-relaxed">
            Describe your business in English or Telugu. Our server-side Gemini engine writes tailored copy, product pricing, testimonials, FAQs, and SEO metadata.
          </p>
        </div>
        <DeleteControl
          id="header-all"
          confirmId={confirmDeleteId}
          onAsk={setConfirmDeleteId}
          onCancel={() => setConfirmDeleteId(null)}
          onAccept={handleClearAll}
        />
      </div>

      {health && !health.geminiConfigured && (
        <NoticeBanner
          type="info"
          message="Server Gemini AI key is not configured yet. Add GEMINI_API_KEY in Settings > Secrets to enable AI website generation."
        />
      )}

      {notice && <NoticeBanner type={notice.type} message={notice.message} onClose={() => setNotice(null)} />}

      {/* 1. Drag & Drop Website Upload Card */}
      <Panel className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1.5 min-w-0">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#fde047]">
              <CloudUpload className="w-4 h-4 shrink-0" />
              <span>Drag &amp; Drop Website Upload</span>
            </div>
            <h2 className="text-2xl font-serif font-medium text-[var(--text-primary)] leading-snug">
              Upload Files or Reference Screenshot for AI
            </h2>
            <p className="text-xs text-[var(--text-secondary)] max-w-xl leading-relaxed">
              Drop existing website files, logos, product images, or a reference screenshot. AI preserves your uploaded images and assets.
            </p>
          </div>
          <DeleteControl
            id="clear-uploads"
            confirmId={confirmDeleteId}
            onAsk={setConfirmDeleteId}
            onCancel={() => setConfirmDeleteId(null)}
            onAccept={() => {
              setUploads([]);
              setNotice({ type: 'info', message: 'Removed all uploaded files.' });
            }}
            size="sm"
          />
        </div>

        <input
          ref={filesInputRef}
          type="file"
          multiple
          accept=".html,.htm,.css,.js,.zip,.png,.jpg,.jpeg,.webp,.gif,.svg,.ico,.json,.xml,.txt,.md"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) void ingestFiles(e.target.files, false);
            e.target.value = '';
          }}
        />
        <input
          ref={screenshotInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) void ingestFiles(e.target.files, true);
            e.target.value = '';
          }}
        />

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          className={`rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center space-y-4 transition-colors ${
            dragActive
              ? 'border-[#fde047] bg-purple-950/35'
              : 'border-[var(--accent-gold)]/45 bg-[var(--bg-canvas)]/70'
          }`}
        >
          <div className="w-12 h-12 mx-auto rounded-xl bg-purple-950/75 border border-purple-500/40 flex items-center justify-center">
            <CloudUpload className="w-6 h-6 text-[#fde047]" />
          </div>
          <div className="space-y-1.5">
            <div className="text-base font-semibold text-[var(--text-primary)]">
              Drag and drop your website files here.
            </div>
            <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto leading-relaxed">
              Supports index.html, style.css, script.js, ZIP archives, and images (PNG, JPG, WebP, GIF, SVG, ICO).
            </p>
          </div>
          <div className="flex flex-col gap-2.5 max-w-sm mx-auto pt-1">
            <GoldButton onClick={() => filesInputRef.current?.click()} className="w-full">
              <FolderOpen className="w-4 h-4" />
              Browse Files
            </GoldButton>
            <button
              type="button"
              onClick={() => screenshotInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-purple-700 hover:bg-purple-600 text-white text-sm font-semibold transition-colors cursor-pointer w-full"
            >
              <ImageIcon className="w-4 h-4" />
              Upload Reference Screenshot
            </button>
          </div>
        </div>

        {uploads.length > 0 && (
          <div className="space-y-2 pt-1">
            <div className="text-xs font-semibold text-[var(--text-secondary)]">
              Uploaded Context Files ({uploads.length})
            </div>
            <div className="grid sm:grid-cols-2 gap-2">
              {uploads.map((asset) => (
                <div
                  key={asset.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {asset.previewUrl ? (
                      <img
                        src={asset.previewUrl}
                        alt={asset.name}
                        className="w-9 h-9 rounded object-cover border border-[var(--border-subtle)] shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded bg-purple-950/60 border border-purple-500/30 flex items-center justify-center shrink-0">
                        <FileCode2 className="w-4 h-4 text-[#fde047]" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[var(--text-primary)] truncate">{asset.name}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {asset.kind === 'screenshot' ? 'Reference Screenshot' : asset.kind === 'code' ? 'Source Code' : 'Asset'} · {formatBytes(asset.size)}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setUploads((prev) => prev.filter((u) => u.id !== asset.id))}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-rose-500/45 bg-rose-950/35 text-[11px] font-medium text-rose-200 hover:bg-rose-900/55 cursor-pointer shrink-0"
                    aria-label={`Delete ${asset.name}`}
                  >
                    <Trash2 className="w-3 h-3" />
                    Delete
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </Panel>

      {/* 2. AI Prompt — Generate or Improve Website Card */}
      <Panel className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1 min-w-0">
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#fde047]">
              <Wand2 className="w-4 h-4 shrink-0" />
              AI Prompt — Generate or Improve Website
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Describe the website you want to build or how AI should upgrade your uploaded files.
            </p>
          </div>
          <DeleteControl
            id="clear-prompt"
            confirmId={confirmDeleteId}
            onAsk={setConfirmDeleteId}
            onCancel={() => setConfirmDeleteId(null)}
            onAccept={() => {
              setPrompt('');
              setPromptMode('generate');
              setNotice({ type: 'info', message: 'Prompt cleared.' });
            }}
            size="sm"
          />
        </div>

        <div className="inline-flex rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-1 w-fit">
          <button
            type="button"
            onClick={() => setPromptMode('generate')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              promptMode === 'generate'
                ? 'bg-[var(--accent-gold)] text-[var(--accent-gold-text)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Generate New
          </button>
          <button
            type="button"
            onClick={() => setPromptMode('improve')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              promptMode === 'improve'
                ? 'bg-[var(--accent-gold)] text-[var(--accent-gold-text)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Improve Uploaded
          </button>
        </div>

        <textarea
          rows={4}
          className={inputCls}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="e.g., Build a modern royal purple & gold saree boutique website with hero banner, product showcase cards, customer reviews, WhatsApp button, and mobile menu..."
        />

        <GoldButton
          onClick={() => void handlePromptGenerate()}
          disabled={loadingSource !== null}
          className="w-full"
        >
          {loadingSource === 'prompt' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          {loadingSource === 'prompt' ? 'Generating Website Code…' : 'Generate Website Code with AI'}
        </GoldButton>
      </Panel>

      {/* 3. AI Business Blueprint Generator Card */}
      <Panel className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#fde047]">AI Business Blueprint Generator</h2>
          <DeleteControl
            id="clear-blueprint"
            confirmId={confirmDeleteId}
            onAsk={setConfirmDeleteId}
            onCancel={() => setConfirmDeleteId(null)}
            onAccept={() => {
              setBusinessName('');
              setCategory(CATEGORIES[0]);
              setSiteLang('en');
              setTone(BRAND_TONES[0]);
              setCityArea('');
              setOfferings('');
              setNotice({ type: 'info', message: 'Business blueprint form cleared.' });
            }}
            size="sm"
          />
        </div>

        <div>
          <FieldLabel htmlFor="bp-name">Business Name *</FieldLabel>
          <input
            id="bp-name"
            className={inputCls}
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            placeholder="e.g. Deccan Royal Menswear"
          />
        </div>

        <div>
          <FieldLabel htmlFor="bp-category">Category</FieldLabel>
          <select
            id="bp-category"
            className={inputCls}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <FieldLabel htmlFor="bp-lang">Website Language</FieldLabel>
          <select
            id="bp-lang"
            className={inputCls}
            value={siteLang}
            onChange={(e) => setSiteLang(e.target.value)}
          >
            {LANGUAGES.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <FieldLabel htmlFor="bp-tone">Brand Voice &amp; Tone</FieldLabel>
          <select
            id="bp-tone"
            className={inputCls}
            value={tone}
            onChange={(e) => setTone(e.target.value)}
          >
            {BRAND_TONES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div>
          <FieldLabel htmlFor="bp-city">City / Service Area</FieldLabel>
          <input
            id="bp-city"
            className={inputCls}
            value={cityArea}
            onChange={(e) => setCityArea(e.target.value)}
            placeholder="e.g. Road No. 12, Banjara Hills, Hyderabad"
          />
        </div>

        <div>
          <FieldLabel htmlFor="bp-offerings">What do you sell or offer?</FieldLabel>
          <textarea
            id="bp-offerings"
            rows={4}
            className={inputCls}
            value={offerings}
            onChange={(e) => setOfferings(e.target.value)}
            placeholder="Delivering dependable quality, transparent service, and modern customer experiences..."
          />
        </div>

        <GoldButton
          onClick={() => void handleBlueprintGenerate()}
          disabled={loadingSource !== null}
          className="w-full"
        >
          {loadingSource === 'blueprint' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          {loadingSource === 'blueprint' ? 'Generating Complete Website…' : 'Generate Complete Website with AI'}
        </GoldButton>
      </Panel>

      {/* 4. Generated Website Preview */}
      {result && (
        <Panel className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">{result.title}</h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">{result.summary}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5">
                <button
                  type="button"
                  onClick={() => setPreviewDevice('desktop')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                    previewDevice === 'desktop'
                      ? 'bg-[var(--accent-gold)] text-[var(--accent-gold-text)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                  Desktop
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDevice('mobile')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                    previewDevice === 'mobile'
                      ? 'bg-[var(--accent-gold)] text-[var(--accent-gold-text)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  Mobile
                </button>
              </div>
              <DeleteControl
                id="clear-result"
                confirmId={confirmDeleteId}
                onAsk={setConfirmDeleteId}
                onCancel={() => setConfirmDeleteId(null)}
                onAccept={() => setResult(null)}
                size="sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <GoldButton onClick={() => void handleSave(false)} disabled={saving}>
              <Save className="w-4 h-4" />
              Save Project
            </GoldButton>
            <SubtleButton onClick={() => void handleSave(true)} disabled={saving}>
              <Edit3 className="w-4 h-4" />
              Edit in Code Editor
            </SubtleButton>
            <SubtleButton
              onClick={() =>
                void downloadProjectZip({
                  id: 'ai',
                  ownerId: uid,
                  name: result.title || 'ai-website',
                  category,
                  html: result.html,
                  css: result.css,
                  js: result.js,
                  seoTitle: result.seoTitle,
                  seoDescription: result.seoDescription,
                  seoKeywords: result.seoKeywords,
                  status: 'draft',
                })
              }
            >
              <Download className="w-4 h-4" />
              ZIP
            </SubtleButton>
            <SubtleButton onClick={() => void handlePromptGenerate()} disabled={loadingSource !== null}>
              <RotateCw className="w-4 h-4" />
              Regenerate
            </SubtleButton>
          </div>

          <div
            className={`mx-auto rounded-xl border border-[var(--border-subtle)] overflow-hidden bg-[#090510] transition-all ${
              previewDevice === 'mobile' ? 'max-w-[390px]' : 'w-full'
            }`}
          >
            <iframe
              title="AI Generated Website Preview"
              sandbox="allow-scripts"
              srcDoc={buildSrcDocPreview(result.html, result.css, result.js, result.title)}
              className="w-full min-h-[500px] bg-[#090510]"
            />
          </div>
        </Panel>
      )}
    </div>
  );
}
