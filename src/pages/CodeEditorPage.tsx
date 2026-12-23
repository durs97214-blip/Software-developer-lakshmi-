import React, { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import JSZip from 'jszip';
import {
  Code2,
  Save,
  FolderOpen,
  Plus,
  Download,
  FileArchive,
  Trash2,
  FileCode2,
  Eye,
  Sparkles,
  Wand2,
  Play,
  Upload,
  AlertTriangle,
  ShieldCheck,
  Monitor,
  Smartphone,
  RotateCcw,
  X,
  Check,
  Loader2,
} from 'lucide-react';
import { Panel, GoldButton, SubtleButton, NoticeBanner, inputCls } from '../components/ui';
import {
  buildSrcDocPreview,
  downloadTextFile,
  generateRobotsTxt,
  generateSitemapXml,
  triggerDownload,
} from '../lib/zipExport';
import { updateProject, createProject, deleteOwnedDoc } from '../lib/firestoreService';
import type { Project } from '../types';

type EditorTab = 'html' | 'css' | 'js' | 'preview';

const STARTER_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>My Custom Website</title>
</head>
<body>
  <header class="hero">
    <p class="eyebrow">Software Developer Lakshmi</p>
    <h1>Welcome to Your Custom Website</h1>
    <p class="subtitle">
      Paste or edit your HTML, CSS, and JavaScript right here and run a live preview instantly.
    </p>
    <button id="demoBtn" class="cta">Test Interactive Button</button>
    <p id="demoMsg" class="status"></p>
  </header>
</body>
</html>`;

const STARTER_CSS = `* { box-sizing: border-box; }
body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 32px 20px;
  font-family: system-ui, -apple-system, sans-serif;
  background: radial-gradient(circle at top, #28134a 0%, #0b0614 70%);
  color: #f8f5ff;
}
.hero {
  max-width: 640px;
  text-align: center;
  padding: 40px 28px;
  border-radius: 20px;
  border: 1px solid rgba(234, 179, 8, 0.35);
  background: rgba(18, 9, 32, 0.85);
}
.eyebrow {
  margin: 0 0 10px;
  font-size: 12px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #fde047;
}
h1 { margin: 0 0 12px; font-size: clamp(26px, 5vw, 40px); }
.subtitle { margin: 0 0 24px; color: #c4b5d6; line-height: 1.6; }
.cta {
  padding: 12px 24px;
  border: none;
  border-radius: 10px;
  background: #eab308;
  color: #0b0614;
  font-weight: 700;
  cursor: pointer;
}
.status { margin: 16px 0 0; min-height: 22px; color: #86efac; font-size: 14px; }`;

const STARTER_JS = `const btn = document.getElementById('demoBtn');
const msg = document.getElementById('demoMsg');
let count = 0;

if (btn && msg) {
  btn.addEventListener('click', () => {
    count += 1;
    msg.textContent = 'Interactive JS working! Click count: ' + count;
  });
}`;

function formatHtmlCode(input: string): string {
  const cleaned = input.replace(/>\s+</g, '><').trim();
  if (!cleaned) return '';
  const tokens = cleaned.replace(/(>)(<)(\/*)/g, '$1\n$2$3').split('\n');
  let indent = 0;
  const voidTags = /^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr|!doctype)/i;
  return tokens
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return '';
      if (/^<\/\w/.test(trimmed)) indent = Math.max(0, indent - 1);
      const out = `${'  '.repeat(indent)}${trimmed}`;
      const isOpening = /^<[^/!]/.test(trimmed) && !/\/>$/.test(trimmed);
      const tagName = trimmed.match(/^<([a-zA-Z0-9-]+)/)?.[1] || '';
      const isSingleLineClosed = tagName && new RegExp(`</${tagName}>\\s*$`, 'i').test(trimmed);
      if (isOpening && !voidTags.test(tagName) && !isSingleLineClosed) {
        indent += 1;
      }
      return out;
    })
    .filter(Boolean)
    .join('\n');
}

function formatCssCode(input: string): string {
  const cleaned = input.trim();
  if (!cleaned) return '';
  return cleaned
    .replace(/\s*\{\s*/g, ' {\n  ')
    .replace(/;\s*/g, ';\n  ')
    .replace(/\s*\}\s*/g, '\n}\n\n')
    .replace(/  \n\}/g, '}')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function formatJsCode(input: string): string {
  const lines = input.replace(/\r\n/g, '\n').split('\n');
  let indent = 0;
  return lines
    .map((line) => {
      const t = line.trim();
      if (!t) return '';
      if (/^[}\])]/.test(t)) indent = Math.max(0, indent - 1);
      const out = `${'  '.repeat(indent)}${t}`;
      const opens = (t.match(/\{/g) || []).length;
      const closes = (t.match(/\}/g) || []).length;
      const net = opens - closes;
      if (net > 0) indent += net;
      return out;
    })
    .join('\n')
    .trim();
}

function buildSmartPreviewDoc(html: string, css: string, js: string, title: string): string {
  const isFullDoc = /<!doctype|<html[\s>]/i.test(html);
  if (!isFullDoc) {
    return buildSrcDocPreview(html, css, js, title);
  }
  let out = html;
  if (css.trim()) {
    const styleTag = `<style>\n${css}\n</style>`;
    out = /<\/head>/i.test(out) ? out.replace(/<\/head>/i, `${styleTag}\n</head>`) : `${styleTag}\n${out}`;
  }
  if (js.trim()) {
    const scriptTag = `<script>\ntry{\n${js}\n}catch(e){console.error(e);}\n</script>`;
    out = /<\/body>/i.test(out) ? out.replace(/<\/body>/i, `${scriptTag}\n</body>`) : `${out}\n${scriptTag}`;
  }
  return out;
}

function renderHighlightedLine(line: string, lang: 'html' | 'css' | 'js', lineIdx: number): React.ReactNode {
  if (!line) return '\n';

  if (lang === 'html') {
    const parts = line.split(/(<!--[\s\S]*?-->|<\/?[a-zA-Z0-9!-]+|\s+[a-zA-Z-:]+="[^"]*"|\s+[a-zA-Z-:]+='[^']*'|\s*\/?>)/g);
    return (
      <span key={lineIdx}>
        {parts.map((part, i) => {
          if (!part) return null;
          if (part.startsWith('<!--')) return <span key={i} className="text-slate-500 italic">{part}</span>;
          if (/^<\/?[a-zA-Z0-9!-]+/.test(part)) return <span key={i} className="text-sky-300">{part}</span>;
          if (/^\s*\/?>$/.test(part)) return <span key={i} className="text-sky-300">{part}</span>;
          const attrMatch = part.match(/^(\s+[a-zA-Z-:]+)(=)([\s\S]+)$/);
          if (attrMatch) {
            return (
              <span key={i}>
                <span className="text-amber-300">{attrMatch[1]}</span>
                <span className="text-slate-400">{attrMatch[2]}</span>
                <span className="text-emerald-300">{attrMatch[3]}</span>
              </span>
            );
          }
          return <span key={i} className="text-[#f4effa]">{part}</span>;
        })}
        {'\n'}
      </span>
    );
  }

  if (lang === 'css') {
    if (line.trim().startsWith('/*')) {
      return <span key={lineIdx} className="text-slate-500 italic">{line}{'\n'}</span>;
    }
    const decl = line.match(/^(\s*)([a-zA-Z-]+)(\s*:\s*)(.+?)(;?)$/);
    if (decl) {
      return (
        <span key={lineIdx}>
          {decl[1]}
          <span className="text-sky-300">{decl[2]}</span>
          <span className="text-slate-400">{decl[3]}</span>
          <span className="text-emerald-300">{decl[4]}</span>
          <span className="text-slate-400">{decl[5]}</span>
          {'\n'}
        </span>
      );
    }
    return <span key={lineIdx} className="text-amber-300">{line}{'\n'}</span>;
  }

  // js
  if (line.trim().startsWith('//')) {
    return <span key={lineIdx} className="text-slate-500 italic">{line}{'\n'}</span>;
  }
  const tokens = line.split(/("[^"]*"|'[^']*'|`[^`]*`|\b(?:const|let|var|function|return|if|else|for|while|new|try|catch|true|false|null|undefined|document|window|console)\b|\b\d+\b)/g);
  return (
    <span key={lineIdx}>
      {tokens.map((tok, i) => {
        if (!tok) return null;
        if (/^["'`]/.test(tok)) return <span key={i} className="text-emerald-300">{tok}</span>;
        if (/^(const|let|var|function|return|if|else|for|while|new|try|catch|true|false|null|undefined)$/.test(tok)) {
          return <span key={i} className="text-fuchsia-300 font-medium">{tok}</span>;
        }
        if (/^(document|window|console)$/.test(tok)) return <span key={i} className="text-sky-300">{tok}</span>;
        if (/^\d+$/.test(tok)) return <span key={i} className="text-amber-300">{tok}</span>;
        return <span key={i} className="text-[#f4effa]">{tok}</span>;
      })}
      {'\n'}
    </span>
  );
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
  const padCls = size === 'sm' ? 'px-3 py-1.5 min-h-[36px] text-xs' : 'px-3.5 py-2 min-h-[40px] text-sm';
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

export function CodeEditorPage({
  uid,
  projects,
  activeProject,
  onSelectProject,
  onReload,
}: {
  uid: string;
  projects: Project[];
  activeProject: Project | null;
  onSelectProject: (p: Project | null) => void;
  onReload: () => Promise<void>;
}) {
  const [tab, setTab] = useState<EditorTab>('html');
  const [projectName, setProjectName] = useState(activeProject?.name || 'My Custom Website');
  const [html, setHtml] = useState(activeProject?.html || STARTER_HTML);
  const [css, setCss] = useState(activeProject?.css || STARTER_CSS);
  const [js, setJs] = useState(activeProject?.js || STARTER_JS);
  const [colorOn, setColorOn] = useState(true);
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [previewNonce, setPreviewNonce] = useState(0);
  const [openDrawer, setOpenDrawer] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [jsError, setJsError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingProjectId, setDeletingProjectId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const highlightRef = useRef<HTMLPreElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (activeProject) {
      setProjectName(activeProject.name || 'My Custom Website');
      setHtml(activeProject.html || '');
      setCss(activeProject.css || '');
      setJs(activeProject.js || '');
    }
  }, [activeProject?.id]);

  // Real JS syntax check
  useEffect(() => {
    if (!js.trim()) {
      setJsError(null);
      return;
    }
    try {
      new Function(js);
      setJsError(null);
    } catch (err) {
      setJsError(err instanceof Error ? err.message : 'JavaScript syntax error');
    }
  }, [js]);

  const codeLang: 'html' | 'css' | 'js' = tab === 'preview' ? 'html' : tab;
  const activeValue = codeLang === 'html' ? html : codeLang === 'css' ? css : js;
  const setActiveValue = codeLang === 'html' ? setHtml : codeLang === 'css' ? setCss : setJs;
  const activeFilename = codeLang === 'html' ? 'index.html' : codeLang === 'css' ? 'style.css' : 'script.js';
  const lines = useMemo(() => activeValue.split('\n'), [activeValue]);

  const syncScroll = () => {
    const el = textareaRef.current;
    if (!el) return;
    if (gutterRef.current) gutterRef.current.scrollTop = el.scrollTop;
    if (highlightRef.current) {
      highlightRef.current.scrollTop = el.scrollTop;
      highlightRef.current.scrollLeft = el.scrollLeft;
    }
  };

  const handleUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      if (file.name.endsWith('.css')) {
        setCss(content);
        setTab('css');
      } else if (file.name.endsWith('.js')) {
        setJs(content);
        setTab('js');
      } else {
        setHtml(content);
        setTab('html');
      }
      setNotice({ type: 'success', message: `Loaded "${file.name}" into editor.` });
    };
    reader.readAsText(file);
  };

  const handleSave = async () => {
    const safeName = projectName.trim() || 'My Custom Website';
    setSaving(true);
    setNotice(null);
    try {
      if (activeProject) {
        await updateProject(activeProject.id, { name: safeName, html, css, js });
        setNotice({ type: 'success', message: `Saved code changes to "${safeName}".` });
      } else {
        const newId = await createProject(uid, {
          name: safeName,
          businessName: safeName,
          category: 'Custom Code',
          html,
          css,
          js,
          status: 'draft',
          pages: ['Home'],
        });
        setNotice({ type: 'success', message: `Saved new cloud project "${safeName}" (${newId.slice(0, 6)}…).` });
      }
      await onReload();
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Failed to save project.' });
    } finally {
      setSaving(false);
    }
  };

  const handleNewScratchpad = () => {
    onSelectProject(null);
    setProjectName('My Custom Website');
    setHtml('');
    setCss('');
    setJs('');
    setTab('html');
    setNotice({ type: 'info', message: 'Started a new blank code project.' });
  };

  const handleLoadStarter = () => {
    setHtml(STARTER_HTML);
    setCss(STARTER_CSS);
    setJs(STARTER_JS);
    setNotice({ type: 'success', message: 'Starter HTML, CSS, and JavaScript loaded.' });
  };

  const handleFormat = () => {
    if (codeLang === 'html') setHtml(formatHtmlCode(html));
    else if (codeLang === 'css') setCss(formatCssCode(css));
    else setJs(formatJsCode(js));
    setNotice({ type: 'success', message: `Formatted ${activeFilename}.` });
  };

  const handleDownloadHtml = () => {
    const doc = buildSmartPreviewDoc(html, css, jsError ? '' : js, projectName.trim() || 'My Custom Website');
    downloadTextFile(doc, 'index.html', 'text/html;charset=utf-8');
    setNotice({ type: 'success', message: 'Downloaded standalone index.html.' });
  };

  const handleDownloadZip = async () => {
    const slug =
      (projectName.trim() || 'website')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'website';
    const zip = new JSZip();
    const doc = buildSmartPreviewDoc(html, css, jsError ? '' : js, projectName.trim() || 'My Custom Website');
    zip.file('index.html', doc);
    zip.file('style.css', css || '');
    zip.file('script.js', js || '');
    zip.file('sitemap.xml', generateSitemapXml(activeProject?.liveUrl || 'https://example.com', ['Home']));
    zip.file('robots.txt', generateRobotsTxt(activeProject?.liveUrl || 'https://example.com'));
    const blob = await zip.generateAsync({ type: 'blob' });
    triggerDownload(blob, `${slug}.zip`);
    setNotice({ type: 'success', message: `Downloaded "${slug}.zip".` });
  };

  const handleDeleteAllCode = () => {
    setHtml('');
    setCss('');
    setJs('');
    setNotice({ type: 'info', message: 'Cleared all HTML, CSS, and JavaScript code buffers.' });
  };

  const handleDeleteCloudProject = async (p: Project) => {
    setDeletingProjectId(p.id);
    setNotice(null);
    try {
      await deleteOwnedDoc('projects', p.id);
      if (activeProject?.id === p.id) {
        onSelectProject(null);
      }
      await onReload();
      setNotice({ type: 'success', message: `Deleted saved project "${p.name}".` });
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Failed to delete project.' });
    } finally {
      setDeletingProjectId(null);
    }
  };

  const previewDoc = useMemo(
    () => buildSmartPreviewDoc(html, css, jsError ? '' : js, projectName.trim() || 'Preview'),
    [html, css, js, jsError, projectName]
  );

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      {/* Top Hero Card matching Screenshot */}
      <Panel className="space-y-4">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#fde047]">
            <Code2 className="w-3.5 h-3.5 shrink-0" />
            <span>Software Developer Lakshmi · Sandboxed Code Studio</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[var(--text-primary)]">
            HTML Code Editor
          </h1>
          <p className="text-sm text-[var(--text-secondary)] max-w-2xl leading-relaxed">
            Paste, write, edit, format, and safely preview your index.html, style.css, and script.js files in an isolated sandbox iframe.
          </p>
          {uid && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-950/35 border border-emerald-500/40 text-xs font-medium text-emerald-200 w-fit">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              Cloud Database Ready
            </div>
          )}
        </div>

        <input
          className={inputCls}
          value={projectName}
          onChange={(e) => setProjectName(e.target.value)}
          placeholder="My Custom Website"
          aria-label="Project Name"
        />

        <GoldButton onClick={() => void handleSave()} disabled={saving} className="w-full">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          {saving ? 'Saving Project…' : 'Save Project'}
        </GoldButton>

        <div className="flex flex-wrap items-center gap-2">
          <SubtleButton
            onClick={() => setOpenDrawer((v) => !v)}
            className="border-purple-500/50 bg-purple-950/45 text-purple-100 hover:bg-purple-900/50"
          >
            <FolderOpen className="w-4 h-4 text-[#fde047]" />
            Open Project ({projects.length})
          </SubtleButton>

          <SubtleButton onClick={handleNewScratchpad}>
            <Plus className="w-4 h-4" />
            New
          </SubtleButton>

          <SubtleButton onClick={handleDownloadHtml}>
            <Download className="w-4 h-4 text-[#fde047]" />
            Download HTML
          </SubtleButton>

          <SubtleButton onClick={() => void handleDownloadZip()}>
            <FileArchive className="w-4 h-4 text-[#fde047]" />
            Download ZIP
          </SubtleButton>

          <label className="inline-flex items-center justify-center gap-2 px-3.5 py-2 min-h-[40px] rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-medium text-sm hover:border-[var(--accent-gold)]/60 hover:text-[#fde047] transition-colors whitespace-nowrap shrink-0 cursor-pointer">
            <Upload className="w-4 h-4" />
            Upload
            <input type="file" accept=".html,.htm,.css,.js" className="sr-only" onChange={handleUpload} />
          </label>

          <DeleteControl
            id="delete-all-code"
            confirmId={confirmDeleteId}
            onAsk={setConfirmDeleteId}
            onCancel={() => setConfirmDeleteId(null)}
            onAccept={handleDeleteAllCode}
            label="Delete Code"
          />
        </div>

        {/* Inline Open Project Picker */}
        {openDrawer && (
          <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#fde047]">Saved Cloud Projects ({projects.length})</span>
              <button
                type="button"
                onClick={() => setOpenDrawer(false)}
                className="p-1 text-[var(--text-muted)] hover:text-white cursor-pointer"
                aria-label="Close project picker"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {projects.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-2">
                No saved projects yet. Click &ldquo;Save Project&rdquo; above to save your current code to the cloud.
              </p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {projects.map((p) => (
                  <div
                    key={p.id}
                    className={`flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg border ${
                      activeProject?.id === p.id
                        ? 'border-[var(--accent-gold)]/60 bg-[var(--bg-elevated)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[var(--text-primary)] truncate">{p.name}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">{p.category}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <SubtleButton
                        onClick={() => {
                          onSelectProject(p);
                          setOpenDrawer(false);
                          setNotice({ type: 'success', message: `Opened "${p.name}".` });
                        }}
                        className="!px-2.5 !py-1 !min-h-[32px] !text-xs"
                      >
                        Open
                      </SubtleButton>
                      <DeleteControl
                        id={`proj-${p.id}`}
                        confirmId={confirmDeleteId}
                        onAsk={setConfirmDeleteId}
                        onCancel={() => setConfirmDeleteId(null)}
                        onAccept={() => void handleDeleteCloudProject(p)}
                        label={deletingProjectId === p.id ? 'Deleting…' : 'Delete'}
                        size="sm"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Panel>

      {notice && <NoticeBanner type={notice.type} message={notice.message} onClose={() => setNotice(null)} />}

      {/* Tab Bar Card matching Screenshot */}
      <Panel className="!p-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'html', label: 'index.html', icon: FileCode2 },
              { id: 'css', label: 'style.css', icon: FileCode2 },
              { id: 'js', label: 'script.js', icon: FileCode2 },
              { id: 'preview', label: 'Live Website Preview', icon: Eye },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  if (item.id === 'preview') setPreviewNonce((n) => n + 1);
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[var(--accent-gold)] text-[var(--accent-gold-text)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
        </div>
      </Panel>

      {/* Load Starter Code Button */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SubtleButton onClick={handleLoadStarter}>
          <Sparkles className="w-4 h-4 text-[#fde047]" />
          Load Starter Code
        </SubtleButton>
      </div>

      {/* Main Editor or Live Website Preview */}
      {tab !== 'preview' ? (
        <Panel className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#fde047]">
              Paste Your {activeFilename} Code Here
            </h2>
            <span className="text-xs font-mono text-[var(--text-muted)] tabular-nums">
              · {lines.length} {lines.length === 1 ? 'line' : 'lines'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <GoldButton
              onClick={() => void handleSave()}
              disabled={saving}
              className="!px-3.5 !py-1.5 !min-h-[38px] !text-xs"
            >
              <Save className="w-3.5 h-3.5" />
              Save Code
            </GoldButton>

            <SubtleButton
              onClick={handleFormat}
              className="!px-3.5 !py-1.5 !min-h-[38px] !text-xs border-purple-500/50 bg-purple-950/45 text-purple-100"
            >
              <Wand2 className="w-3.5 h-3.5 text-[#fde047]" />
              Format Code
            </SubtleButton>

            <DeleteControl
              id={`clear-${codeLang}`}
              confirmId={confirmDeleteId}
              onAsk={setConfirmDeleteId}
              onCancel={() => setConfirmDeleteId(null)}
              onAccept={() => {
                setActiveValue('');
                setNotice({ type: 'info', message: `Cleared ${activeFilename}.` });
              }}
              label="Clear Code"
              size="sm"
            />

            <SubtleButton
              onClick={() => setColorOn((v) => !v)}
              className="!px-3 !py-1.5 !min-h-[38px] !text-xs"
            >
              Color: {colorOn ? 'On' : 'Off'}
            </SubtleButton>

            <button
              type="button"
              onClick={() => {
                setPreviewNonce((n) => n + 1);
                setTab('preview');
              }}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-1.5 min-h-[38px] rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              Run Preview
            </button>
          </div>

          {/* Code Editor Surface with Line Numbers + Optional Safe Syntax Highlight */}
          <div className="relative flex rounded-xl border border-[var(--border-subtle)] bg-[#07040d] overflow-hidden h-[460px]">
            {/* Line number gutter */}
            <div
              ref={gutterRef}
              aria-hidden="true"
              className="w-12 shrink-0 py-3 pr-2.5 text-right font-mono text-xs leading-6 text-slate-500 bg-[#0b0614] border-r border-[var(--border-subtle)] select-none overflow-hidden tabular-nums"
            >
              {lines.map((_, i) => (
                <div key={i}>{i + 1}</div>
              ))}
            </div>

            {/* Layered highlight + textarea */}
            <div className="relative flex-1 min-w-0 h-full overflow-hidden">
              {colorOn && (
                <pre
                  ref={highlightRef}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 m-0 p-3 font-mono text-xs sm:text-sm leading-6 whitespace-pre overflow-hidden"
                >
                  {lines.map((line, i) => renderHighlightedLine(line, codeLang, i))}
                </pre>
              )}
              <textarea
                ref={textareaRef}
                value={activeValue}
                onChange={(e) => setActiveValue(e.target.value)}
                onScroll={syncScroll}
                spellCheck={false}
                autoCapitalize="off"
                autoComplete="off"
                autoCorrect="off"
                wrap="off"
                aria-label={`${activeFilename} code editor`}
                placeholder={`Paste or write your ${activeFilename} code here...`}
                className={`relative z-10 w-full h-full m-0 p-3 font-mono text-xs sm:text-sm leading-6 whitespace-pre overflow-auto focus:outline-none resize-none bg-transparent ${
                  colorOn ? 'text-transparent caret-[#fde047] selection:bg-purple-500/40' : 'text-[#f4effa]'
                }`}
              />
            </div>
          </div>

          {jsError && (
            <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-rose-950/70 border border-rose-700/60 text-xs text-rose-200 font-mono">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>JS Syntax Error: {jsError}</span>
            </div>
          )}
        </Panel>
      ) : (
        <Panel className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Eye className="w-4 h-4 text-[#fde047]" />
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">Live Website Preview (Sandboxed)</h2>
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
              <SubtleButton
                onClick={() => setPreviewNonce((n) => n + 1)}
                className="!px-2.5 !py-1 !min-h-[34px] !text-xs"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Refresh
              </SubtleButton>
              <DeleteControl
                id="delete-preview-code"
                confirmId={confirmDeleteId}
                onAsk={setConfirmDeleteId}
                onCancel={() => setConfirmDeleteId(null)}
                onAccept={handleDeleteAllCode}
                label="Delete"
                size="sm"
              />
            </div>
          </div>

          <div
            className={`mx-auto rounded-xl border border-[var(--border-subtle)] overflow-hidden bg-[#0a0612] transition-all ${
              previewDevice === 'mobile' ? 'max-w-[390px]' : 'w-full'
            }`}
          >
            <iframe
              key={previewNonce}
              title="Sandboxed Website Preview"
              sandbox="allow-scripts"
              srcDoc={previewDoc}
              className="w-full h-[540px] bg-[#0a0612]"
            />
          </div>
        </Panel>
      )}
    </div>
  );
}
