import { useEffect, useMemo, useState, type DragEvent } from 'react';
import {
  Monitor,
  Smartphone,
  Plus,
  Trash2,
  Save,
  GripVertical,
  Check,
  Loader2,
  Undo2,
  Redo2,
  RotateCw,
  Sparkles,
  Download,
} from 'lucide-react';
import { Panel, GoldButton, SubtleButton, FieldLabel, NoticeBanner, inputCls } from '../components/ui';
import { buildSrcDocPreview, downloadProjectZip } from '../lib/zipExport';
import { updateProject, createProject, deleteOwnedDoc } from '../lib/firestoreService';
import { GENERATED_IMAGES } from '../lib/templates';
import type { Project, ServerHealth } from '../types';

interface EditorSection {
  id: string;
  eyebrow: string;
  heading: string;
  body: string;
  imageUrl: string;
  ctaLabel: string;
}

interface EditorSnapshot {
  sections: EditorSection[];
  bgColor: string;
  accentColor: string;
  textColor: string;
}

function defaultSections(project: Project | null): EditorSection[] {
  return [
    {
      id: 'hero',
      eyebrow: project?.category ? `${project.category} Studio` : 'Custom Web Design & Development',
      heading: project?.businessName || project?.name || 'Software Developer Lakshmi',
      body:
        project?.description ||
        'Modern, mobile-responsive websites crafted for growing brands and local businesses with clean design and fast delivery.',
      imageUrl: '',
      ctaLabel: 'Get Started',
    },
    {
      id: 'services',
      eyebrow: 'What We Deliver',
      heading: 'Our Services',
      body: 'Custom web engineering, SEO optimization, free hosting guidance, and fast delivery tailored to your business goals.',
      imageUrl: '',
      ctaLabel: 'Contact Us',
    },
  ];
}

function escapeHtml(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderSectionsHtml(sections: EditorSection[], brand: string) {
  const safeBrand = escapeHtml(brand);
  const body = sections
    .map((s, idx) => {
      const img = s.imageUrl
        ? `<div class="media"><img src="${escapeHtml(s.imageUrl)}" alt="${escapeHtml(s.heading)}" /></div>`
        : '';
      const eyebrow = s.eyebrow.trim()
        ? `<p class="eyebrow">${escapeHtml(s.eyebrow.trim())}</p>`
        : '';
      return `<section class="${idx === 0 ? 'hero' : 'block'}">
  <div class="copy">
    ${eyebrow}
    <${idx === 0 ? 'h1' : 'h2'}>${escapeHtml(s.heading)}</${idx === 0 ? 'h1' : 'h2'}>
    <p class="desc">${escapeHtml(s.body)}</p>
    ${s.ctaLabel ? `<a href="#contact" class="btn">${escapeHtml(s.ctaLabel)}</a>` : ''}
  </div>
  ${img}
</section>`;
    })
    .join('\n');
  return `<header><span class="brand">${safeBrand}</span><a href="#contact" class="btn">Contact</a></header><main>${body || '<section class="hero"><div class="copy"><h1>No sections yet</h1><p class="desc">Switch to Edit mode and add a section.</p></div></section>'}</main><footer id="contact"><span>${safeBrand}</span><span>Built with Software Developer Lakshmi</span></footer>`;
}

function renderSectionsCss(bg: string, accent: string, text: string) {
  return `* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: Georgia, 'Times New Roman', serif; background: radial-gradient(circle at top right, #231426 0%, ${bg} 62%); color: ${text}; line-height: 1.55; min-height: 100vh; }
header, footer { display: flex; justify-content: space-between; align-items: center; padding: 20px 6%; border-bottom: 1px solid rgba(255,255,255,0.09); gap: 16px; }
footer { border-bottom: none; border-top: 1px solid rgba(255,255,255,0.09); font-size: 0.85rem; opacity: 0.72; font-family: system-ui, sans-serif; }
.brand { font-weight: 700; font-size: 1.15rem; letter-spacing: 0.01em; }
.hero, .block { padding: 56px 6%; display: grid; grid-template-columns: 1fr 1fr; gap: 32px; align-items: center; border-bottom: 1px solid rgba(255,255,255,0.06); }
.hero:not(:has(.media)), .block:not(:has(.media)) { grid-template-columns: 1fr; }
.eyebrow { font-family: system-ui, sans-serif; font-size: 0.92rem; font-weight: 600; color: ${accent}; margin-bottom: 14px; }
h1 { font-size: clamp(2rem, 5vw, 3.35rem); line-height: 1.14; margin-bottom: 18px; font-weight: 600; }
h2 { font-size: clamp(1.5rem, 3vw, 2.2rem); line-height: 1.2; margin-bottom: 12px; font-weight: 600; }
.desc { font-family: system-ui, sans-serif; font-size: 1rem; opacity: 0.78; margin-bottom: 24px; max-width: 58ch; line-height: 1.65; }
.btn { display: inline-block; font-family: system-ui, sans-serif; padding: 11px 22px; border-radius: 10px; background: ${accent}; color: #0a0612; text-decoration: none; font-weight: 700; font-size: 0.9rem; white-space: nowrap; }
.media img { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 14px; display: block; border: 1px solid rgba(255,255,255,0.1); }
@media (max-width: 720px) { .hero, .block { grid-template-columns: 1fr; padding: 38px 6%; } header { padding: 16px 5%; } }`;
}

export function LiveEditorPage({
  uid,
  projects,
  activeProject,
  health,
  onSelectProject,
  onReload,
}: {
  uid: string;
  projects: Project[];
  activeProject: Project | null;
  health?: ServerHealth | null;
  onSelectProject: (p: Project | null) => void;
  onReload: () => Promise<void>;
}) {
  const [sections, setSections] = useState<EditorSection[]>(() => defaultSections(activeProject));
  const [bgColor, setBgColor] = useState('#0c0716');
  const [accentColor, setAccentColor] = useState('#eab308');
  const [textColor, setTextColor] = useState('#f6f3fb');
  const [customAiHtml, setCustomAiHtml] = useState<string | null>(null);
  const [customAiCss, setCustomAiCss] = useState<string | null>(null);
  const [customAiJs, setCustomAiJs] = useState<string>('');

  const [history, setHistory] = useState<EditorSnapshot[]>([]);
  const [future, setFuture] = useState<EditorSnapshot[]>([]);

  const [viewMode, setViewMode] = useState<'edit' | 'preview'>('preview');
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [previewNonce, setPreviewNonce] = useState(0);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  useEffect(() => {
    setSections(defaultSections(activeProject));
    setCustomAiHtml(null);
    setCustomAiCss(null);
    setCustomAiJs('');
    setHistory([]);
    setFuture([]);
    setConfirmDeleteId(null);
  }, [activeProject?.id]);

  const currentSnapshot = (): EditorSnapshot => ({
    sections: sections.map((s) => ({ ...s })),
    bgColor,
    accentColor,
    textColor,
  });

  const commitChange = (updater: (snap: EditorSnapshot) => EditorSnapshot) => {
    const prev = currentSnapshot();
    const next = updater(prev);
    setHistory((h) => [...h.slice(-24), prev]);
    setFuture([]);
    setSections(next.sections);
    setBgColor(next.bgColor);
    setAccentColor(next.accentColor);
    setTextColor(next.textColor);
    setCustomAiHtml(null);
    setCustomAiCss(null);
    setCustomAiJs('');
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setFuture((f) => [currentSnapshot(), ...f]);
    setHistory((h) => h.slice(0, -1));
    setSections(prev.sections);
    setBgColor(prev.bgColor);
    setAccentColor(prev.accentColor);
    setTextColor(prev.textColor);
    setCustomAiHtml(null);
    setCustomAiCss(null);
  };

  const handleRedo = () => {
    if (future.length === 0) return;
    const next = future[0];
    setHistory((h) => [...h, currentSnapshot()]);
    setFuture((f) => f.slice(1));
    setSections(next.sections);
    setBgColor(next.bgColor);
    setAccentColor(next.accentColor);
    setTextColor(next.textColor);
    setCustomAiHtml(null);
    setCustomAiCss(null);
  };

  const brand = activeProject?.businessName || activeProject?.name || 'Software Developer Lakshmi';
  const liveHtml = useMemo(() => customAiHtml ?? renderSectionsHtml(sections, brand), [customAiHtml, sections, brand]);
  const liveCss = useMemo(
    () => customAiCss ?? renderSectionsCss(bgColor, accentColor, textColor),
    [customAiCss, bgColor, accentColor, textColor]
  );

  const handleDrop = (targetIdx: number, e: DragEvent) => {
    e.preventDefault();
    if (dragIdx === null || dragIdx === targetIdx) return;
    commitChange((snap) => {
      const next = [...snap.sections];
      const [moved] = next.splice(dragIdx, 1);
      next.splice(targetIdx, 0, moved);
      return { ...snap, sections: next };
    });
    setDragIdx(null);
  };

  const handleRegenerateAi = async () => {
    if (health && !health.geminiConfigured) {
      setNotice({
        type: 'info',
        message: 'Gemini AI API key is not configured on the server yet. Add GEMINI_API_KEY in Settings > Secrets to use Regenerate AI.',
      });
      return;
    }
    setRegenerating(true);
    setNotice(null);
    try {
      const res = await fetch('/api/ai/generate-website', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brandName: brand,
          websiteType: activeProject?.category || 'Business Website',
          prompt:
            activeProject?.description ||
            `Create a refined editorial dark-plum and gold website for ${brand} featuring: ${sections.map((s) => s.heading).join(', ')}`,
          language: 'en',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.result) {
        setNotice({
          type: res.status === 503 ? 'info' : 'error',
          message: data.error || 'Could not regenerate website with AI.',
        });
        return;
      }
      setCustomAiHtml(String(data.result.html || ''));
      setCustomAiCss(String(data.result.css || ''));
      setCustomAiJs(String(data.result.js || ''));
      setViewMode('preview');
      setPreviewNonce((n) => n + 1);
      setNotice({ type: 'success', message: 'AI regenerated the live website design. Click Save Project to keep it.' });
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'AI regeneration failed.' });
    } finally {
      setRegenerating(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setNotice(null);
    try {
      if (activeProject) {
        await updateProject(activeProject.id, { html: liveHtml, css: liveCss, js: customAiJs });
        setNotice({ type: 'success', message: `Saved visual edits to "${activeProject.name}".` });
      } else {
        const id = await createProject(uid, {
          name: 'Visual Editor Website',
          businessName: brand,
          category: 'Business',
          html: liveHtml,
          css: liveCss,
          js: customAiJs,
          status: 'draft',
          pages: ['Home', 'Services', 'Contact'],
        });
        setNotice({ type: 'success', message: `Created new project (${id.slice(0, 6)}…) from Live Editor.` });
      }
      await onReload();
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Failed to save changes.' });
    } finally {
      setSaving(false);
    }
  };

  const handleExportZip = async () => {
    const tempProject: Project = activeProject
      ? { ...activeProject, html: liveHtml, css: liveCss, js: customAiJs }
      : {
          id: 'draft',
          ownerId: uid,
          name: brand,
          businessName: brand,
          category: 'Business',
          html: liveHtml,
          css: liveCss,
          js: customAiJs,
          status: 'draft',
          pages: ['Home', 'Services', 'Contact'],
        };
    await downloadProjectZip(tempProject);
    setNotice({ type: 'success', message: `Downloaded ZIP package for "${brand}".` });
  };

  const handleConfirmDeleteProject = async () => {
    setDeleting(true);
    setNotice(null);
    try {
      if (activeProject) {
        const removedName = activeProject.name;
        await deleteOwnedDoc('projects', activeProject.id);
        onSelectProject(null);
        await onReload();
        setSections([]);
        setCustomAiHtml(null);
        setCustomAiCss(null);
        setNotice({ type: 'success', message: `Deleted project "${removedName}".` });
      } else {
        commitChange((snap) => ({ ...snap, sections: [] }));
        setNotice({ type: 'info', message: 'Cleared all draft sections.' });
      }
      setConfirmDeleteId(null);
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Unable to delete.' });
    } finally {
      setDeleting(false);
    }
  };

  const renderDeleteButton = (id: string, onAccept: () => void, label = 'Delete', small = false) => {
    const cls = small ? 'px-2.5 py-1.5 min-h-[34px] text-xs' : 'px-3.5 py-2 min-h-[40px] text-sm';
    if (confirmDeleteId === id) {
      return (
        <div className="inline-flex items-center gap-1.5 flex-wrap shrink-0">
          <button
            type="button"
            disabled={deleting}
            onClick={() => {
              onAccept();
              if (id !== 'header-project') setConfirmDeleteId(null);
            }}
            className={`inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold disabled:opacity-50 cursor-pointer whitespace-nowrap ${cls}`}
          >
            {deleting && id === 'header-project' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            Accept Delete
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={() => setConfirmDeleteId(null)}
            className={`inline-flex items-center rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-white font-medium cursor-pointer whitespace-nowrap ${cls}`}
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
        className={`inline-flex items-center gap-1.5 rounded-lg border border-rose-500/45 bg-rose-950/35 text-rose-200 hover:bg-rose-900/55 font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${cls}`}
      >
        <Trash2 className="w-3.5 h-3.5" />
        {label}
      </button>
    );
  };

  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      {/* Compact Toolbar Panel matching Screenshot */}
      <Panel className="space-y-3">
        {/* Row 1: Undo / Redo / Edit-Preview segmented toggle / Project Selector */}
        <div className="flex flex-wrap items-center gap-2">
          <SubtleButton
            onClick={handleUndo}
            disabled={history.length === 0}
            className="!px-3 !py-1.5 !min-h-[38px] !text-xs"
          >
            <Undo2 className="w-3.5 h-3.5" />
            Undo
          </SubtleButton>

          <SubtleButton
            onClick={handleRedo}
            disabled={future.length === 0}
            className="!px-3 !py-1.5 !min-h-[38px] !text-xs"
          >
            <Redo2 className="w-3.5 h-3.5" />
            Redo
          </SubtleButton>

          <div className="inline-flex rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('edit')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'edit'
                  ? 'bg-[var(--accent-gold)] text-[var(--accent-gold-text)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('preview');
                setPreviewNonce((n) => n + 1);
              }}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'preview'
                  ? 'bg-[var(--accent-gold)] text-[var(--accent-gold-text)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Preview
            </button>
          </div>

          <select
            className="px-3 py-1.5 min-h-[38px] rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] sm:ml-auto max-w-full"
            value={activeProject?.id || ''}
            onChange={(e) => {
              const found = projects.find((p) => p.id === e.target.value) || null;
              onSelectProject(found);
            }}
            aria-label="Select project"
          >
            <option value="">New Draft Layout</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        {/* Row 2: Desktop / Mobile / Refresh */}
        <div className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-1 w-fit">
          <button
            type="button"
            onClick={() => setDevice('desktop')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              device === 'desktop'
                ? 'bg-[var(--accent-gold)] text-[var(--accent-gold-text)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            Desktop
          </button>
          <button
            type="button"
            onClick={() => setDevice('mobile')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              device === 'mobile'
                ? 'bg-[var(--accent-gold)] text-[var(--accent-gold-text)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            Mobile
          </button>
          <button
            type="button"
            onClick={() => setPreviewNonce((n) => n + 1)}
            aria-label="Refresh preview"
            className="inline-flex items-center justify-center p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[#fde047] hover:bg-[var(--bg-elevated)] cursor-pointer transition-colors"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Row 3: Regenerate AI / Save Project / ZIP / Always-visible Delete */}
        <div className="flex flex-wrap items-center gap-2">
          <SubtleButton
            onClick={() => void handleRegenerateAi()}
            disabled={regenerating}
            className="border-[var(--accent-gold)]/60 text-[#fde047] hover:border-[var(--accent-gold)]"
          >
            {regenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-[#fde047]" />}
            {regenerating ? 'Regenerating…' : 'Regenerate AI'}
          </SubtleButton>

          <GoldButton onClick={() => void handleSave()} disabled={saving || deleting}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {saving ? 'Saving…' : 'Save Project'}
          </GoldButton>

          <SubtleButton onClick={() => void handleExportZip()}>
            <Download className="w-4 h-4" />
            ZIP
          </SubtleButton>

          {renderDeleteButton('header-project', () => void handleConfirmDeleteProject(), 'Delete')}
        </div>
      </Panel>

      {notice && <NoticeBanner type={notice.type} message={notice.message} onClose={() => setNotice(null)} />}

      {/* Custom AI banner if AI regenerated HTML is active */}
      {customAiHtml !== null && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-purple-950/45 border border-purple-500/45 text-xs text-purple-100">
          <span>Showing AI-generated layout in preview. Switch back to visual section builder anytime.</span>
          <SubtleButton
            onClick={() => {
              setCustomAiHtml(null);
              setCustomAiCss(null);
              setCustomAiJs('');
            }}
            className="!px-3 !py-1 !min-h-[30px] !text-xs"
          >
            Use Section Builder
          </SubtleButton>
        </div>
      )}

      {/* Preview Mode vs Edit Mode */}
      {viewMode === 'preview' ? (
        <Panel className="!p-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)]">
            <span className="text-sm text-[var(--text-secondary)] truncate">
              Live Preview · <span className="text-[var(--text-primary)] font-medium">{brand}</span>
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-mono text-[var(--text-muted)] lowercase">{device}</span>
              {renderDeleteButton('preview-clear', () => void handleConfirmDeleteProject(), 'Delete', true)}
            </div>
          </div>
          <div className="flex justify-center bg-[var(--bg-canvas)] p-3 sm:p-4">
            <iframe
              key={previewNonce}
              title="Live Website Visual Preview"
              sandbox="allow-scripts"
              srcDoc={buildSrcDocPreview(liveHtml, liveCss, customAiJs, brand)}
              className={`min-h-[600px] rounded-xl border border-[var(--border-strong)] bg-[#0a0612] transition-all ${
                device === 'mobile' ? 'w-[375px] max-w-full' : 'w-full'
              }`}
            />
          </div>
        </Panel>
      ) : (
        <div className="space-y-4">
          {/* Theme Palette */}
          <Panel className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">Theme Palette</h2>
              {renderDeleteButton(
                'reset-palette',
                () =>
                  commitChange((snap) => ({
                    ...snap,
                    bgColor: '#0c0716',
                    accentColor: '#eab308',
                    textColor: '#f6f3fb',
                  })),
                'Delete',
                true
              )}
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <FieldLabel>Background</FieldLabel>
                <input
                  type="color"
                  value={bgColor}
                  onChange={(e) => commitChange((s) => ({ ...s, bgColor: e.target.value }))}
                  className="w-full h-10 rounded cursor-pointer bg-transparent"
                />
              </div>
              <div>
                <FieldLabel>Accent Gold</FieldLabel>
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) => commitChange((s) => ({ ...s, accentColor: e.target.value }))}
                  className="w-full h-10 rounded cursor-pointer bg-transparent"
                />
              </div>
              <div>
                <FieldLabel>Text Color</FieldLabel>
                <input
                  type="color"
                  value={textColor}
                  onChange={(e) => commitChange((s) => ({ ...s, textColor: e.target.value }))}
                  className="w-full h-10 rounded cursor-pointer bg-transparent"
                />
              </div>
            </div>
          </Panel>

          {/* Sections Editor */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">Sections (drag to reorder)</h2>
              <div className="flex items-center gap-2">
                <SubtleButton
                  className="!px-3 !py-1.5 !min-h-[34px] !text-xs"
                  onClick={() =>
                    commitChange((snap) => ({
                      ...snap,
                      sections: [
                        ...snap.sections,
                        {
                          id: `sec_${Date.now()}`,
                          eyebrow: 'Featured Highlight',
                          heading: 'New Section',
                          body: 'Highlight an offer, testimonial, or product feature here.',
                          imageUrl: '',
                          ctaLabel: 'Learn More',
                        },
                      ],
                    }))
                  }
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Section
                </SubtleButton>
                {renderDeleteButton(
                  'delete-all-sections',
                  () => {
                    commitChange((snap) => ({ ...snap, sections: [] }));
                    setNotice({ type: 'info', message: 'All sections deleted. Click Add Section to start again.' });
                  },
                  'Delete All',
                  true
                )}
              </div>
            </div>

            {sections.length === 0 && (
              <Panel className="py-8 text-center">
                <p className="text-xs text-[var(--text-secondary)]">No sections left. Click Add Section to add one.</p>
              </Panel>
            )}

            {sections.map((sec, idx) => (
              <div
                key={sec.id}
                draggable
                onDragStart={() => setDragIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => handleDrop(idx, e)}
                className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 space-y-2.5 cursor-move"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                    <GripVertical className="w-4 h-4" />
                    <span>Section {idx + 1}</span>
                  </div>
                  {renderDeleteButton(
                    `sec-${sec.id}`,
                    () =>
                      commitChange((snap) => ({
                        ...snap,
                        sections: snap.sections.filter((s) => s.id !== sec.id),
                      })),
                    'Delete',
                    true
                  )}
                </div>
                <input
                  className={inputCls}
                  value={sec.eyebrow}
                  onChange={(e) =>
                    setSections((prev) => prev.map((s) => (s.id === sec.id ? { ...s, eyebrow: e.target.value } : s)))
                  }
                  placeholder="Small gold eyebrow line (optional)"
                />
                <input
                  className={inputCls}
                  value={sec.heading}
                  onChange={(e) =>
                    setSections((prev) => prev.map((s) => (s.id === sec.id ? { ...s, heading: e.target.value } : s)))
                  }
                  placeholder="Section heading"
                />
                <textarea
                  rows={2}
                  className={inputCls}
                  value={sec.body}
                  onChange={(e) =>
                    setSections((prev) => prev.map((s) => (s.id === sec.id ? { ...s, body: e.target.value } : s)))
                  }
                  placeholder="Section description"
                />
                <div className="grid sm:grid-cols-2 gap-2">
                  <select
                    className={inputCls}
                    value={sec.imageUrl}
                    onChange={(e) =>
                      commitChange((snap) => ({
                        ...snap,
                        sections: snap.sections.map((s) => (s.id === sec.id ? { ...s, imageUrl: e.target.value } : s)),
                      }))
                    }
                  >
                    <option value="">No Image</option>
                    <option value={GENERATED_IMAGES.heroPlatform}>Studio Hero</option>
                    <option value={GENERATED_IMAGES.restaurant}>Dining Photo</option>
                    <option value={GENERATED_IMAGES.fashion}>Silk Textile</option>
                    <option value={GENERATED_IMAGES.watch}>Timepiece</option>
                    <option value={GENERATED_IMAGES.agency}>Agency Desk</option>
                  </select>
                  <input
                    className={inputCls}
                    value={sec.ctaLabel}
                    onChange={(e) =>
                      setSections((prev) => prev.map((s) => (s.id === sec.id ? { ...s, ctaLabel: e.target.value } : s)))
                    }
                    placeholder="Button text"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
