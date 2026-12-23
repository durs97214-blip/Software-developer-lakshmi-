import React, { useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  Upload,
  FileCode2,
  FileText,
  FolderArchive,
  Image as ImageIcon,
  ClipboardPaste,
  Sparkles,
  Wand2,
  Monitor,
  Tablet,
  Smartphone,
  Maximize2,
  X,
  Save,
  SlidersHorizontal,
  Download,
  Trash2,
  Loader2,
  Check,
  Eye,
} from 'lucide-react';
import { GoldButton, SubtleButton, FieldLabel, NoticeBanner, inputCls } from './ui';
import { createProject } from '../lib/firestoreService';
import { buildSrcDocPreview, downloadProjectZip, downloadTextFile } from '../lib/zipExport';
import type { Project, ServerHealth } from '../types';

type PreviewViewport = 'desktop' | 'tablet' | 'mobile';
type FileKind = 'html' | 'css' | 'js' | 'image';

interface UploadedTemplateFile {
  id: string;
  name: string;
  path: string;
  kind: FileKind;
  size: number;
  content: string; // text for html/css/js, data URL for image
}

interface PreviewSiteData {
  title: string;
  summary: string;
  source: 'uploaded' | 'ai-prompt' | 'ai-customized';
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  html: string;
  css: string;
  js: string;
  savedProjectId?: string;
}

const PROMPT_DRAFT_KEY = 'sdl_template_prompt_draft_v1';
const BIZ_DRAFT_KEY = 'sdl_template_prompt_biz_v1';

function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getMimeForImage(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.ico')) return 'image/x-icon';
  return 'application/octet-stream';
}

function classifyFileKind(name: string): FileKind | null {
  const lower = name.toLowerCase();
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.js') || lower.endsWith('.mjs')) return 'js';
  if (/\.(png|jpe?g|webp|gif|svg|ico)$/.test(lower)) return 'image';
  return null;
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.readAsText(file);
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function parseFullHtmlDocument(raw: string): {
  title: string;
  bodyHtml: string;
  styles: string;
  scripts: string;
} {
  let working = raw;
  let title = '';
  const styleParts: string[] = [];
  const scriptParts: string[] = [];

  const titleMatch = working.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (titleMatch?.[1]) {
    title = titleMatch[1].replace(/\s+/g, ' ').trim();
  }

  working = working.replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, (_m, css) => {
    if (css && css.trim()) styleParts.push(css.trim());
    return '';
  });

  working = working.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (full, attrs, js) => {
    if (/\bsrc\s*=/i.test(attrs || '')) return full;
    if (js && js.trim()) scriptParts.push(js.trim());
    return '';
  });

  const bodyMatch = working.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const bodyHtml = bodyMatch ? bodyMatch[1].trim() : working.trim();

  // Strip local stylesheet/script tags that we are already inlining cleanly
  const cleanedBody = bodyHtml
    .replace(/<link[^>]*rel=["']stylesheet["'][^>]*>/gi, '')
    .replace(/<script\b[^>]*src=["'](?!https?:\/\/)[^"']*["'][^>]*><\/script>/gi, '');

  return {
    title,
    bodyHtml: cleanedBody.trim(),
    styles: styleParts.join('\n\n'),
    scripts: scriptParts.join('\n\n'),
  };
}

function resolveUploadedImageUrls(code: string, images: UploadedTemplateFile[]): string {
  if (!images.length || !code) return code;
  let out = code;
  for (const img of images) {
    const escapedPath = img.path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const escapedName = img.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const patterns = [
      new RegExp(`(["'(])\\.\\/?${escapedPath}\\1`, 'gi'),
      new RegExp(`(["'(])${escapedPath}\\1`, 'gi'),
      new RegExp(`(["'(])(?:[^"'()]*\\/)?${escapedName}\\1`, 'gi'),
    ];
    for (const re of patterns) {
      out = out.replace(re, `$1${img.content}$1`);
    }
  }
  return out;
}

function buildStandaloneInlineHtml(site: {
  title: string;
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string;
  html: string;
  css: string;
  js: string;
}): string {
  const safeTitle = (site.seoTitle || site.title || 'Custom Template').replace(/[<>]/g, '');
  const safeDesc = (site.seoDescription || `${site.title} — Software Developer Lakshmi`).replace(/"/g, '&quot;');
  const safeKeywords = (site.seoKeywords || '').replace(/"/g, '&quot;');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <meta name="description" content="${safeDesc}" />
  ${safeKeywords ? `<meta name="keywords" content="${safeKeywords}" />` : ''}
  <style>${site.css || ''}</style>
</head>
<body>
${site.html || ''}
<script>try{${site.js || ''}}catch(e){console.error(e);}</script>
</body>
</html>`;
}

function compileUploadedFiles(files: UploadedTemplateFile[], fallbackName: string): PreviewSiteData | null {
  const htmlFiles = files.filter((f) => f.kind === 'html');
  const cssFiles = files.filter((f) => f.kind === 'css');
  const jsFiles = files.filter((f) => f.kind === 'js');
  const imageFiles = files.filter((f) => f.kind === 'image');

  if (!htmlFiles.length && !cssFiles.length && !jsFiles.length && !imageFiles.length) {
    return null;
  }

  // Prefer index.html if present
  const primaryHtml =
    htmlFiles.find((f) => /(^|\/)index\.html?$/i.test(f.path)) ||
    htmlFiles.find((f) => /^index\.html?$/i.test(f.name)) ||
    htmlFiles[0];

  let parsedTitle = fallbackName.trim() || '';
  let bodyHtml = '';
  const combinedCssParts: string[] = [];
  const combinedJsParts: string[] = [];

  if (primaryHtml) {
    const parsed = parseFullHtmlDocument(primaryHtml.content);
    if (!parsedTitle && parsed.title) parsedTitle = parsed.title;
    bodyHtml = parsed.bodyHtml;
    if (parsed.styles) combinedCssParts.push(parsed.styles);
    if (parsed.scripts) combinedJsParts.push(parsed.scripts);
  } else if (imageFiles.length > 0) {
    // Show a clean responsive gallery preview when only images are uploaded
    const cards = imageFiles
      .map(
        (img) =>
          `<figure class="uploaded-card"><img src="${img.content}" alt="${img.name.replace(/"/g, '&quot;')}" /><figcaption>${img.name.replace(/[<>]/g, '')}</figcaption></figure>`
      )
      .join('\n');
    bodyHtml = `<main class="uploaded-gallery"><h1>${(parsedTitle || 'Uploaded Assets Preview').replace(/[<>]/g, '')}</h1><p>Upload an HTML file or paste a prompt to turn these images into a complete website.</p><div class="grid">${cards}</div></main>`;
    combinedCssParts.push(
      `body{margin:0;font-family:system-ui,-apple-system,sans-serif;background:#0e0916;color:#f5f0ff;padding:28px}.uploaded-gallery{max-width:980px;margin:0 auto}h1{margin:0 0 8px;font-size:28px}p{margin:0 0 22px;color:#c9bddf;font-size:14px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:16px}.uploaded-card{margin:0;background:#1a1226;border:1px solid #35274a;border-radius:12px;overflow:hidden}.uploaded-card img{width:100%;height:180px;object-fit:cover;display:block}.uploaded-card figcaption{padding:10px 12px;font-size:12px;color:#dcd2ee;word-break:break-word}`
    );
  }

  for (const cssFile of cssFiles) {
    if (cssFile.content.trim()) {
      combinedCssParts.push(`/* ${cssFile.name} */\n${cssFile.content}`);
    }
  }
  for (const jsFile of jsFiles) {
    if (jsFile.content.trim()) {
      combinedJsParts.push(`/* ${jsFile.name} */\n${jsFile.content}`);
    }
  }

  const finalHtml = resolveUploadedImageUrls(bodyHtml, imageFiles);
  const finalCss = resolveUploadedImageUrls(combinedCssParts.join('\n\n'), imageFiles);
  const finalJs = combinedJsParts.join('\n\n');

  const title = parsedTitle || primaryHtml?.name.replace(/\.html?$/i, '') || 'Uploaded Template';

  return {
    title,
    summary: `Live preview compiled from ${files.length} uploaded file${files.length === 1 ? '' : 's'}.`,
    source: 'uploaded',
    seoTitle: title,
    seoDescription: `${title} — Uploaded template preview`,
    seoKeywords: '',
    html: finalHtml,
    css: finalCss,
    js: finalJs,
  };
}

function viewportWidthCls(vp: PreviewViewport): string {
  if (vp === 'mobile') return 'w-[375px] max-w-full';
  if (vp === 'tablet') return 'w-[768px] max-w-full';
  return 'w-full';
}

export function TemplateUploadPromptStudio({
  uid,
  health,
  onOpenProject,
  onReload,
  onIncrementDownload,
}: {
  uid: string;
  health?: ServerHealth | null;
  onOpenProject: (proj: Project, target: 'live-editor' | 'code-editor') => void;
  onReload: () => Promise<void>;
  onIncrementDownload: () => void;
}) {
  const [files, setFiles] = useState<UploadedTemplateFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [businessName, setBusinessName] = useState<string>(() => {
    try {
      return localStorage.getItem(BIZ_DRAFT_KEY) || '';
    } catch {
      return '';
    }
  });
  const [prompt, setPrompt] = useState<string>(() => {
    try {
      return localStorage.getItem(PROMPT_DRAFT_KEY) || '';
    } catch {
      return '';
    }
  });
  const [previewSite, setPreviewSite] = useState<PreviewSiteData | null>(null);
  const [viewport, setViewport] = useState<PreviewViewport>('desktop');
  const [fullscreen, setFullscreen] = useState(false);
  const [busyMode, setBusyMode] = useState<'none' | 'generate' | 'customize' | 'saving'>('none');
  const [speedMode, setSpeedMode] = useState<'fast' | 'detailed'>('fast');
  const [autoPreviewOnPaste, setAutoPreviewOnPaste] = useState<boolean>(() => {
    try {
      return localStorage.getItem('sdl_auto_preview_on_paste_v1') !== 'false';
    } catch {
      return true;
    }
  });
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (busyMode !== 'generate' && busyMode !== 'customize') {
      setElapsedSec(0);
      return;
    }
    const start = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSec(Number(((Date.now() - start) / 1000).toFixed(1)));
    }, 200);
    return () => window.clearInterval(timer);
  }, [busyMode]);

  useEffect(() => {
    try {
      localStorage.setItem(PROMPT_DRAFT_KEY, prompt);
    } catch {
      // ignore storage quota errors
    }
  }, [prompt]);

  useEffect(() => {
    try {
      localStorage.setItem(BIZ_DRAFT_KEY, businessName);
    } catch {
      // ignore storage quota errors
    }
  }, [businessName]);

  const hasCodeFiles = useMemo(
    () => files.some((f) => f.kind === 'html' || f.kind === 'css' || f.kind === 'js'),
    [files]
  );

  const previewDoc = useMemo(() => {
    if (!previewSite) return '';
    return buildSrcDocPreview(previewSite.html, previewSite.css, previewSite.js, previewSite.title);
  }, [previewSite]);

  const renderDeleteBtn = (id: string, onAccept: () => void, label = 'Delete') => {
    if (confirmDeleteId === id) {
      return (
        <span className="inline-flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => {
              onAccept();
              setConfirmDeleteId(null);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 cursor-pointer whitespace-nowrap"
          >
            <Check className="w-3.5 h-3.5" />
            Accept Delete
          </button>
          <button
            type="button"
            onClick={() => setConfirmDeleteId(null)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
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
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-lg border border-rose-700/60 bg-rose-950/35 text-xs font-medium text-rose-200 hover:bg-rose-900/50 cursor-pointer whitespace-nowrap shrink-0"
      >
        <Trash2 className="w-3.5 h-3.5" />
        {label}
      </button>
    );
  };

  const ingestFileList = async (list: FileList | File[]) => {
    const arr = Array.from(list);
    if (!arr.length) return;
    setUploadingFiles(true);
    setNotice(null);

    const added: UploadedTemplateFile[] = [];
    const skipped: string[] = [];

    try {
      for (const file of arr) {
        const lower = file.name.toLowerCase();
        if (lower.endsWith('.zip')) {
          try {
            const zip = await JSZip.loadAsync(file);
            const entries = Object.values(zip.files).filter(
              (entry) => !entry.dir && !entry.name.startsWith('__MACOSX/') && !entry.name.split('/').pop()?.startsWith('._')
            );
            for (const entry of entries) {
              const kind = classifyFileKind(entry.name);
              if (!kind) continue;
              const baseName = entry.name.split('/').pop() || entry.name;
              if (kind === 'image') {
                const base64 = await entry.async('base64');
                const mime = getMimeForImage(baseName);
                const approxBytes = Math.round((base64.length * 3) / 4);
                added.push({
                  id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
                  name: baseName,
                  path: entry.name.replace(/^\/+/, ''),
                  kind,
                  size: approxBytes,
                  content: `data:${mime};base64,${base64}`,
                });
              } else {
                const text = await entry.async('string');
                added.push({
                  id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
                  name: baseName,
                  path: entry.name.replace(/^\/+/, ''),
                  kind,
                  size: text.length,
                  content: text,
                });
              }
            }
          } catch {
            skipped.push(`${file.name} (invalid ZIP)`);
          }
          continue;
        }

        const kind = classifyFileKind(file.name);
        if (!kind) {
          skipped.push(file.name);
          continue;
        }

        if (kind === 'image') {
          if (file.size > 4 * 1024 * 1024) {
            skipped.push(`${file.name} (>4MB)`);
            continue;
          }
          const dataUrl = await readFileAsDataUrl(file);
          added.push({
            id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            name: file.name,
            path: file.name,
            kind,
            size: file.size,
            content: dataUrl,
          });
        } else {
          if (file.size > 2 * 1024 * 1024) {
            skipped.push(`${file.name} (>2MB)`);
            continue;
          }
          const text = await readFileAsText(file);
          added.push({
            id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            name: file.name,
            path: file.name,
            kind,
            size: file.size,
            content: text,
          });
        }
      }

      if (added.length > 0) {
        setFiles((prev) => {
          const next = [...prev, ...added];
          const compiled = compileUploadedFiles(next, businessName);
          if (compiled) {
            setPreviewSite(compiled);
          }
          return next;
        });
        setNotice({
          type: 'success',
          message: `Added ${added.length} file${added.length === 1 ? '' : 's'} and updated Live Preview.${skipped.length ? ` Skipped: ${skipped.join(', ')}.` : ''}`,
        });
        setTimeout(() => {
          previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 120);
      } else {
        setNotice({
          type: 'error',
          message: skipped.length
            ? `No supported files found. Skipped: ${skipped.join(', ')}. Upload .html, .css, .js, .zip, or images.`
            : 'No supported template files were found.',
        });
      }
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to process uploaded files.',
      });
    } finally {
      setUploadingFiles(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      void ingestFileList(e.dataTransfer.files);
    }
  };

  const handleRemoveFile = (id: string) => {
    setFiles((prev) => {
      const next = prev.filter((f) => f.id !== id);
      if (previewSite?.source === 'uploaded') {
        const recompiled = compileUploadedFiles(next, businessName);
        setPreviewSite(recompiled);
      }
      return next;
    });
    setNotice({ type: 'info', message: 'Removed uploaded file.' });
  };

  const handleClearAllFiles = () => {
    setFiles([]);
    if (previewSite?.source === 'uploaded') {
      setPreviewSite(null);
    }
    setNotice({ type: 'info', message: 'Deleted all uploaded template files.' });
  };

  const handleCancelGeneration = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setBusyMode('none');
    setNotice({ type: 'info', message: 'Stopped AI generation.' });
  };

  const handlePastePrompt = async () => {
    setNotice(null);
    if (!navigator.clipboard?.readText) {
      setNotice({
        type: 'info',
        message: 'Clipboard reading is blocked by this browser. Long-press or press Ctrl+V inside the prompt box to paste.',
      });
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setNotice({ type: 'info', message: 'Your clipboard is empty. Copy a prompt first, then tap Paste Prompt.' });
        return;
      }
      setPrompt(text);
      if (autoPreviewOnPaste && text.trim().length >= 5) {
        if (hasCodeFiles && text.trim().length >= 10) {
          void handleCustomizeUploadedWithPrompt(text);
        } else {
          void handleGenerateFromPrompt(text);
        }
      } else {
        setNotice({ type: 'success', message: 'Pasted prompt from clipboard.' });
      }
    } catch {
      setNotice({
        type: 'info',
        message: 'Browser denied clipboard permission. Long-press or press Ctrl+V inside the prompt box to paste.',
      });
    }
  };

  const handleGenerateFromPrompt = async (promptOverride?: string) => {
    const trimmed = (promptOverride ?? prompt).trim();
    if (trimmed.length < 5) {
      setNotice({ type: 'error', message: 'Paste or type a website prompt (at least 5 characters) first.' });
      return;
    }
    if (health && !health.geminiConfigured) {
      setNotice({
        type: 'error',
        message: 'Gemini AI API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const startedAt = Date.now();
    setBusyMode('generate');
    setNotice(null);
    try {
      const resp = await fetch('/api/ai/generate-website', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          prompt: trimmed,
          websiteType: 'Template / Motion Website',
          brandName: businessName.trim(),
          language: 'en',
          speed: speedMode,
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        result?: {
          title: string;
          summary: string;
          seoTitle: string;
          seoDescription: string;
          seoKeywords: string;
          html: string;
          css: string;
          js: string;
        };
      };
      if (!resp.ok || !data.ok || !data.result) {
        throw new Error(data.error || 'AI generation failed.');
      }
      const images = files.filter((f) => f.kind === 'image');
      const tookSec = ((Date.now() - startedAt) / 1000).toFixed(1);
      setPreviewSite({
        title: data.result.title || businessName.trim() || 'AI Generated Website',
        summary: data.result.summary || 'Generated automatically from your pasted prompt.',
        source: 'ai-prompt',
        seoTitle: data.result.seoTitle || data.result.title || 'AI Website',
        seoDescription: data.result.seoDescription || '',
        seoKeywords: data.result.seoKeywords || '',
        html: resolveUploadedImageUrls(data.result.html, images),
        css: resolveUploadedImageUrls(data.result.css, images),
        js: data.result.js || '',
      });
      setNotice({ type: 'success', message: `Live preview ready automatically in ${tookSec}s!` });
      setTimeout(() => {
        previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 100);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to generate website from prompt.',
      });
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setBusyMode('none');
      }
    }
  };

  const handleCustomizeUploadedWithPrompt = async (promptOverride?: string) => {
    if (!hasCodeFiles) {
      setNotice({ type: 'error', message: 'Upload an HTML, CSS, JS, or ZIP template first.' });
      return;
    }
    const trimmedPrompt = (promptOverride ?? prompt).trim();
    if (trimmedPrompt.length < 10) {
      setNotice({
        type: 'error',
        message: 'Paste or type customization instructions (at least 10 characters) first.',
      });
      return;
    }
    if (health && !health.geminiConfigured) {
      setNotice({
        type: 'error',
        message: 'Gemini AI API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const compiled = compileUploadedFiles(files, businessName);
    if (!compiled) {
      setNotice({ type: 'error', message: 'Could not read uploaded template source.' });
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const startedAt = Date.now();
    setBusyMode('customize');
    setNotice(null);
    try {
      const images = files.filter((f) => f.kind === 'image');
      const finalBizName = businessName.trim() || compiled.title || 'My Business';
      const resp = await fetch('/api/ai/customize-template', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          templateName: compiled.title,
          templateCategory: 'Uploaded Template',
          speed: speedMode,
          templateHtml: compiled.html,
          templateCss: compiled.css,
          templateJs: compiled.js,
          businessName: finalBizName,
          businessCategory: 'Custom Website',
          businessDescription: trimmedPrompt,
          hasLogo: false,
          photoCount: Math.min(8, images.length),
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        result?: {
          title: string;
          summary: string;
          seoTitle: string;
          seoDescription: string;
          seoKeywords: string;
          html: string;
          css: string;
          js: string;
        };
      };
      if (!resp.ok || !data.ok || !data.result) {
        throw new Error(data.error || 'AI template customization failed.');
      }

      let customizedHtml = data.result.html || '';
      images.slice(0, 8).forEach((img, idx) => {
        const markerRe = new RegExp(`<img([^>]*data-user-photo=["']${idx}["'][^>]*)>`, 'gi');
        customizedHtml = customizedHtml.replace(markerRe, `<img$1 src="${img.content}">`);
      });

      setPreviewSite({
        title: data.result.title || finalBizName,
        summary: data.result.summary || 'Uploaded template customized automatically with AI.',
        source: 'ai-customized',
        seoTitle: data.result.seoTitle || finalBizName,
        seoDescription: data.result.seoDescription || '',
        seoKeywords: data.result.seoKeywords || '',
        html: customizedHtml,
        css: data.result.css || '',
        js: data.result.js || '',
      });
      const tookSec = ((Date.now() - startedAt) / 1000).toFixed(1);
      setNotice({ type: 'success', message: `Uploaded template customized live in ${tookSec}s!` });
      setTimeout(() => {
        previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 100);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to customize uploaded template.',
      });
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setBusyMode('none');
      }
    }
  };

  const buildProjectPayload = (site: PreviewSiteData): Omit<Project, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> => ({
    name: (businessName.trim() || site.title || 'Uploaded Template').slice(0, 120),
    businessName: businessName.trim() || site.title || '',
    category: site.source === 'uploaded' ? 'Uploaded Template' : 'AI Template',
    description: prompt.trim().slice(0, 1200) || site.summary,
    theme: 'Motion Template Studio',
    pages: ['Home'],
    html: site.html,
    css: site.css,
    js: site.js,
    status: 'draft',
    liveUrl: '',
    whatsapp: '',
    contactEmail: '',
    contactPhone: '',
    seoTitle: site.seoTitle,
    seoDescription: site.seoDescription,
    seoKeywords: site.seoKeywords,
  });

  const handleSaveProject = async (): Promise<Project | null> => {
    if (!previewSite) return null;
    if (previewSite.savedProjectId) {
      return {
        id: previewSite.savedProjectId,
        ownerId: uid,
        ...buildProjectPayload(previewSite),
      };
    }
    setBusyMode('saving');
    setNotice(null);
    try {
      const payload = buildProjectPayload(previewSite);
      const id = await createProject(uid, payload);
      setPreviewSite((prev) => (prev ? { ...prev, savedProjectId: id } : prev));
      await onReload();
      setNotice({ type: 'success', message: `Saved "${payload.name}" to My Websites.` });
      return { id, ownerId: uid, ...payload };
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Could not save project to database.',
      });
      return null;
    } finally {
      setBusyMode('none');
    }
  };

  const handleEditInLiveEditor = async () => {
    const saved = await handleSaveProject();
    if (saved) {
      onOpenProject(saved, 'live-editor');
    }
  };

  const handleDownloadHtml = () => {
    if (!previewSite) return;
    const htmlDoc = buildStandaloneInlineHtml(previewSite);
    const slug =
      (businessName.trim() || previewSite.title || 'template')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'template';
    downloadTextFile(htmlDoc, `${slug}-index.html`, 'text/html;charset=utf-8');
    onIncrementDownload();
    setNotice({ type: 'success', message: `Downloaded ${slug}-index.html.` });
  };

  const handleDownloadZip = async () => {
    if (!previewSite) return;
    const projectObj: Project = {
      id: previewSite.savedProjectId || 'temp',
      ownerId: uid,
      ...buildProjectPayload(previewSite),
    };
    await downloadProjectZip(projectObj);
    onIncrementDownload();
    setNotice({ type: 'success', message: `Downloaded ${projectObj.name} ZIP bundle.` });
  };

  const handleResetStudio = () => {
    setFiles([]);
    setPrompt('');
    setBusinessName('');
    setPreviewSite(null);
    setFullscreen(false);
    try {
      localStorage.removeItem(PROMPT_DRAFT_KEY);
      localStorage.removeItem(BIZ_DRAFT_KEY);
    } catch {
      // ignore
    }
    setNotice({ type: 'info', message: 'Cleared uploaded files, prompt, and live preview.' });
  };

  const fileIcon = (kind: FileKind) => {
    if (kind === 'html') return <FileCode2 className="w-4 h-4 text-[var(--accent-gold)] shrink-0" />;
    if (kind === 'css') return <FileText className="w-4 h-4 text-sky-400 shrink-0" />;
    if (kind === 'js') return <FileCode2 className="w-4 h-4 text-emerald-400 shrink-0" />;
    return <ImageIcon className="w-4 h-4 text-purple-300 shrink-0" />;
  };

  return (
    <section className="rounded-xl border border-[var(--accent-gold)]/45 bg-[var(--bg-canvas)] p-4 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
        <div className="min-w-0">
          <div className="text-xs font-medium text-[var(--accent-gold)]">
            Custom Upload · Prompt Paste · Instant Live Preview
          </div>
          <h3 className="text-lg sm:text-xl font-semibold text-[var(--text-primary)] mt-0.5">
            Upload Template Files or Paste a Prompt
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-2xl">
            Drag and drop HTML, CSS, JS, ZIP, or image files—or paste any prompt (like from MotionSites.ai)—to preview and customize it live right here.
          </p>
        </div>
        {renderDeleteBtn('studio-reset-all', handleResetStudio, 'Delete All')}
      </div>

      {notice && <NoticeBanner type={notice.type} message={notice.message} onClose={() => setNotice(null)} />}

      {/* Two-Column Input Zone: Drag & Drop Upload + Prompt Paste */}
      <div className="grid lg:grid-cols-2 gap-5 items-stretch">
        {/* Left: Drag & Drop Upload */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Upload className="w-4 h-4 text-[var(--accent-gold)]" />
              <span className="text-sm font-semibold text-[var(--text-primary)]">
                Upload / Drag &amp; Drop Files
              </span>
            </div>
            {files.length > 0 && renderDeleteBtn('studio-clear-files', handleClearAllFiles, `Delete Files (${files.length})`)}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".html,.htm,.css,.js,.mjs,.zip,image/*"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) {
                void ingestFileList(e.target.files);
              }
              e.target.value = '';
            }}
          />

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`flex flex-col items-center justify-center text-center gap-2.5 rounded-xl border-2 border-dashed px-4 py-7 transition-colors cursor-pointer ${
              isDragging
                ? 'border-[var(--accent-gold)] bg-[var(--accent-gold)]/10'
                : 'border-[var(--border-strong)] bg-[var(--bg-canvas)] hover:border-[var(--accent-gold)]/70'
            }`}
          >
            {uploadingFiles ? (
              <Loader2 className="w-7 h-7 text-[var(--accent-gold)] animate-spin" />
            ) : (
              <FolderArchive className="w-7 h-7 text-[var(--accent-gold)]" />
            )}
            <div className="space-y-1">
              <div className="text-sm font-semibold text-[var(--text-primary)]">
                {uploadingFiles ? 'Reading template files…' : 'Drag & drop files here or tap to browse'}
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                Supports .html, .css, .js, .zip packages, and images (PNG, JPG, WebP, SVG)
              </div>
            </div>
            <SubtleButton
              onClick={(e) => {
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              className="!min-h-[36px] !text-xs !px-3"
            >
              <Upload className="w-3.5 h-3.5" />
              Browse Files
            </SubtleButton>
          </div>

          {files.length > 0 && (
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {files.map((file) => (
                <div
                  key={file.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {fileIcon(file.kind)}
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                        {file.path}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] uppercase">
                        {file.kind} · {formatBytes(file.size)}
                      </div>
                    </div>
                  </div>
                  {renderDeleteBtn(`file-${file.id}`, () => handleRemoveFile(file.id), 'Delete')}
                </div>
              ))}
            </div>
          )}

          {files.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              <SubtleButton
                onClick={() => {
                  const compiled = compileUploadedFiles(files, businessName);
                  if (compiled) {
                    setPreviewSite(compiled);
                    setNotice({ type: 'success', message: 'Live Preview refreshed from uploaded files.' });
                    previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                  }
                }}
                className="!min-h-[38px] !text-xs"
              >
                <Eye className="w-3.5 h-3.5" />
                Preview Uploaded Files
              </SubtleButton>
            </div>
          )}
        </div>

        {/* Right: Prompt Paste Studio */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--accent-gold)]" />
              <span className="text-sm font-semibold text-[var(--text-primary)]">
                Paste Prompt to Generate / Customize
              </span>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <SubtleButton onClick={() => void handlePastePrompt()} className="!min-h-[34px] !text-xs !px-3">
                <ClipboardPaste className="w-3.5 h-3.5" />
                Paste Prompt
              </SubtleButton>
              {renderDeleteBtn(
                'studio-clear-prompt',
                () => {
                  if (busyMode === 'generate' || busyMode === 'customize') {
                    handleCancelGeneration();
                  }
                  setPrompt('');
                  try {
                    localStorage.removeItem(PROMPT_DRAFT_KEY);
                  } catch {
                    // ignore
                  }
                  setNotice({ type: 'info', message: 'Cleared prompt text.' });
                },
                'Delete'
              )}
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="studio-biz-name">Business / Project Name (optional)</FieldLabel>
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="studio-biz-name"
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="e.g. Sri Lakshmi Jewellery, Hyderabad"
                className={`${inputCls} flex-1 min-w-[160px]`}
              />
              {renderDeleteBtn(
                'studio-clear-biz',
                () => {
                  setBusinessName('');
                  try {
                    localStorage.removeItem(BIZ_DRAFT_KEY);
                  } catch {
                    // ignore
                  }
                  setNotice({ type: 'info', message: 'Cleared business name.' });
                },
                'Delete'
              )}
            </div>
          </div>

          {/* Fast Mode & Auto-Preview Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5">
                <button
                  type="button"
                  onClick={() => setSpeedMode('fast')}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                    speedMode === 'fast'
                      ? 'bg-[var(--accent-gold)] text-[var(--accent-gold-text)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Fast Preview
                </button>
                <button
                  type="button"
                  onClick={() => setSpeedMode('detailed')}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                    speedMode === 'detailed'
                      ? 'bg-[var(--accent-gold)] text-[var(--accent-gold-text)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Detailed
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAutoPreviewOnPaste((prev) => {
                    const next = !prev;
                    try {
                      localStorage.setItem('sdl_auto_preview_on_paste_v1', String(next));
                    } catch {
                      // ignore
                    }
                    return next;
                  });
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-medium cursor-pointer transition-colors ${
                  autoPreviewOnPaste
                    ? 'border-emerald-500/60 bg-emerald-950/40 text-emerald-200'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)]'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${autoPreviewOnPaste ? 'bg-emerald-400' : 'bg-zinc-500'}`} />
                Auto on Paste: {autoPreviewOnPaste ? 'ON' : 'OFF'}
              </button>
            </div>
            {renderDeleteBtn(
              'studio-reset-fast-opts',
              () => {
                setSpeedMode('fast');
                setAutoPreviewOnPaste(false);
                try {
                  localStorage.setItem('sdl_auto_preview_on_paste_v1', 'false');
                } catch {
                  // ignore
                }
                setNotice({ type: 'info', message: 'Reset preview speed and Auto on Paste options.' });
              },
              'Delete'
            )}
          </div>

          <div className="flex-1 flex flex-col">
            <FieldLabel htmlFor="studio-prompt-input">Website Prompt</FieldLabel>
            <textarea
              id="studio-prompt-input"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onPaste={(e) => {
                if (!autoPreviewOnPaste || busyMode !== 'none') return;
                const pasted = e.clipboardData?.getData('text') || '';
                if (pasted.trim().length >= 10) {
                  const combined = pasted.trim();
                  setTimeout(() => {
                    if (hasCodeFiles) {
                      void handleCustomizeUploadedWithPrompt(combined);
                    } else {
                      void handleGenerateFromPrompt(combined);
                    }
                  }, 60);
                }
              }}
              rows={6}
              placeholder="Paste any website prompt from MotionSites.ai or describe the exact website design, sections, colours, 3D animations, and contact details you want…"
              className={`${inputCls} resize-y min-h-[132px] flex-1`}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <GoldButton
              onClick={() => void handleGenerateFromPrompt()}
              disabled={busyMode !== 'none'}
              className="flex-1 min-w-[170px]"
            >
              {busyMode === 'generate' || busyMode === 'customize' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              {busyMode === 'generate'
                ? `Generating… ${elapsedSec.toFixed(1)}s`
                : busyMode === 'customize'
                ? `Customizing… ${elapsedSec.toFixed(1)}s`
                : 'Generate from Prompt'}
            </GoldButton>

            {(busyMode === 'generate' || busyMode === 'customize') && (
              <SubtleButton onClick={handleCancelGeneration} className="!text-rose-200 !border-rose-500/50">
                <X className="w-4 h-4" />
                Stop
              </SubtleButton>
            )}

            {hasCodeFiles && busyMode !== 'generate' && busyMode !== 'customize' && (
              <SubtleButton
                onClick={() => void handleCustomizeUploadedWithPrompt()}
                disabled={busyMode !== 'none'}
                className="flex-1 min-w-[180px]"
              >
                <Wand2 className="w-4 h-4" />
                Customize Uploaded
              </SubtleButton>
            )}

            {renderDeleteBtn(
              'studio-clear-prompt-bar',
              () => {
                if (busyMode === 'generate' || busyMode === 'customize') {
                  handleCancelGeneration();
                }
                setPrompt('');
                try {
                  localStorage.removeItem(PROMPT_DRAFT_KEY);
                } catch {
                  // ignore
                }
                setNotice({ type: 'info', message: 'Cleared prompt text.' });
              },
              'Delete'
            )}
          </div>
        </div>
      </div>

      {/* Same-Screen Live Preview */}
      {previewSite && (
        <div
          ref={previewRef}
          className="rounded-xl border border-[var(--accent-gold)]/45 bg-[var(--bg-surface)] overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[var(--border-subtle)]">
            <div className="min-w-0">
              <div className="text-xs font-medium text-[var(--accent-gold)]">
                Live Preview ·{' '}
                {previewSite.source === 'uploaded'
                  ? 'Uploaded Files'
                  : previewSite.source === 'ai-customized'
                  ? 'AI Customized Template'
                  : 'AI Prompt Build'}
              </div>
              <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                {previewSite.title}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5">
                {(
                  [
                    { id: 'desktop', label: 'Desktop', icon: Monitor },
                    { id: 'tablet', label: 'Tablet', icon: Tablet },
                    { id: 'mobile', label: 'Mobile', icon: Smartphone },
                  ] as const
                ).map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setViewport(id)}
                    aria-label={label}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                      viewport === id
                        ? 'bg-[var(--accent-gold)] text-[var(--accent-gold-text)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{label}</span>
                  </button>
                ))}
              </div>
              <SubtleButton
                onClick={() => setFullscreen(true)}
                className="!min-h-[34px] !px-2.5 !text-xs"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                Full Screen
              </SubtleButton>
              {renderDeleteBtn(
                'studio-clear-preview',
                () => {
                  setPreviewSite(null);
                  setNotice({ type: 'info', message: 'Closed live preview.' });
                },
                'Delete Preview'
              )}
            </div>
          </div>

          <div className="p-3 sm:p-4 bg-[#07050c] flex justify-center">
            <div
              className={`${viewportWidthCls(viewport)} transition-all rounded-lg overflow-hidden border border-[var(--border-subtle)] bg-white`}
            >
              <iframe
                title={`Live Preview - ${previewSite.title}`}
                srcDoc={previewDoc}
                sandbox="allow-scripts allow-forms"
                className="w-full h-[460px] sm:h-[540px] border-0 bg-white block"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 px-4 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
            <GoldButton
              onClick={() => void handleSaveProject()}
              disabled={busyMode !== 'none'}
              className="!min-h-[38px] !text-xs"
            >
              {busyMode === 'saving' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              {previewSite.savedProjectId ? 'Saved in My Websites' : 'Save Project'}
            </GoldButton>
            <SubtleButton
              onClick={() => void handleEditInLiveEditor()}
              disabled={busyMode !== 'none'}
              className="!min-h-[38px] !text-xs"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Edit Website
            </SubtleButton>
            <SubtleButton onClick={handleDownloadHtml} className="!min-h-[38px] !text-xs">
              <Download className="w-3.5 h-3.5" />
              Download index.html
            </SubtleButton>
            <SubtleButton onClick={() => void handleDownloadZip()} className="!min-h-[38px] !text-xs">
              <FolderArchive className="w-3.5 h-3.5" />
              Download ZIP
            </SubtleButton>
          </div>
        </div>
      )}

      {/* Full Screen Preview Modal */}
      {fullscreen && previewSite && (
        <div className="fixed inset-0 z-50 bg-black/90 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)]">
            <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
              Full Screen Preview — {previewSite.title}
            </div>
            <div className="flex items-center gap-2">
              {renderDeleteBtn(
                'studio-fullscreen-delete',
                () => {
                  setFullscreen(false);
                  setPreviewSite(null);
                },
                'Delete Preview'
              )}
              <SubtleButton onClick={() => setFullscreen(false)} className="!min-h-[34px] !px-3 !text-xs">
                <X className="w-4 h-4" />
                Close
              </SubtleButton>
            </div>
          </div>
          <iframe
            title={`Full Screen Preview - ${previewSite.title}`}
            srcDoc={previewDoc}
            sandbox="allow-scripts allow-forms"
            className="w-full flex-1 border-0 bg-white"
          />
        </div>
      )}
    </section>
  );
}
