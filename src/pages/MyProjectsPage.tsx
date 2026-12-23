import React, { useRef, useState } from 'react';
import {
  Eye,
  Edit3,
  Copy,
  Trash2,
  Download,
  Globe,
  Check,
  X,
  Loader2,
  SlidersHorizontal,
  CheckCircle2,
  Upload,
  FolderPlus,
  Search,
  FileJson,
} from 'lucide-react';
import {
  Panel,
  GoldButton,
  SubtleButton,
  NoticeBanner,
  inputCls,
} from '../components/ui';
import { createProject, updateProject, deleteOwnedDoc } from '../lib/firestoreService';
import { buildSrcDocPreview, downloadProjectZip, downloadTextFile } from '../lib/zipExport';
import { formatTimestamp } from '../lib/firebase';
import type { Project } from '../types';

type FilterTab = 'all' | 'draft' | 'published' | 'archived';

const FILTER_TABS: { id: FilterTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'draft', label: 'Draft' },
  { id: 'published', label: 'Ready' },
  { id: 'archived', label: 'Delivered' },
];

function statusLabel(status: Project['status']): string {
  if (status === 'published') return 'Ready';
  if (status === 'archived') return 'Delivered';
  return 'Draft';
}

export function MyProjectsPage({
  uid,
  projects,
  onReload,
  onCreateNew,
  onOpenProject,
}: {
  uid: string;
  projects: Project[];
  onReload: () => Promise<void>;
  onCreateNew: () => void;
  onOpenProject: (p: Project, mode: 'live-editor' | 'code-editor') => void;
}) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<FilterTab>('all');
  const [preview, setPreview] = useState<Project | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deletingAll, setDeletingAll] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  const filtered = projects.filter((p) => {
    const matchesStatus = statusFilter === 'all' || p.status === statusFilter;
    const q = query.trim().toLowerCase();
    const matchesQuery =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q) ||
      (p.businessName || '').toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const handleRestoreJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setNotice({ type: 'error', message: 'Backup JSON file must be smaller than 2 MB.' });
      return;
    }
    setRestoring(true);
    setNotice(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const rawList = Array.isArray(parsed)
        ? parsed
        : typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as { projects?: unknown[] }).projects)
        ? (parsed as { projects: unknown[] }).projects
        : typeof parsed === 'object' && parsed !== null
        ? [parsed]
        : [];

      const validItems = rawList.filter(
        (item): item is Record<string, unknown> =>
          typeof item === 'object' && item !== null && ('name' in item || 'html' in item || 'businessName' in item)
      );

      if (validItems.length === 0) {
        setNotice({ type: 'error', message: 'Invalid backup JSON. Export a project JSON first and try again.' });
        return;
      }

      let imported = 0;
      for (const item of validItems.slice(0, 10)) {
        const rawStatus = String(item.status || 'draft');
        const safeStatus: Project['status'] =
          rawStatus === 'published' || rawStatus === 'archived' ? rawStatus : 'draft';
        await createProject(uid, {
          name: String(item.name || item.businessName || 'Restored Website').slice(0, 120),
          businessName: String(item.businessName || item.name || '').slice(0, 120),
          category: String(item.category || 'Business').slice(0, 60),
          description: String(item.description || '').slice(0, 1200),
          theme: String(item.theme || 'Royal Plum & Gold').slice(0, 60),
          pages: Array.isArray(item.pages) ? item.pages.map((pg) => String(pg).slice(0, 60)).slice(0, 10) : ['Home'],
          html: typeof item.html === 'string' ? item.html : '',
          css: typeof item.css === 'string' ? item.css : '',
          js: typeof item.js === 'string' ? item.js : '',
          status: safeStatus,
          liveUrl: typeof item.liveUrl === 'string' ? item.liveUrl : '',
          whatsapp: typeof item.whatsapp === 'string' ? item.whatsapp : '',
          contactEmail: typeof item.contactEmail === 'string' ? item.contactEmail : '',
          contactPhone: typeof item.contactPhone === 'string' ? item.contactPhone : '',
          seoTitle: typeof item.seoTitle === 'string' ? item.seoTitle : '',
          seoDescription: typeof item.seoDescription === 'string' ? item.seoDescription : '',
          seoKeywords: typeof item.seoKeywords === 'string' ? item.seoKeywords : '',
        });
        imported += 1;
      }

      await onReload();
      setNotice({
        type: 'success',
        message: `Restored ${imported} website project${imported === 1 ? '' : 's'} from "${file.name}".`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Could not parse backup JSON file.',
      });
    } finally {
      setRestoring(false);
    }
  };

  const handleBackupProjectJson = (p: Project) => {
    const slug = p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project';
    const payload = {
      name: p.name,
      businessName: p.businessName || '',
      category: p.category,
      description: p.description || '',
      theme: p.theme || '',
      pages: p.pages || [],
      html: p.html,
      css: p.css,
      js: p.js,
      status: p.status,
      liveUrl: p.liveUrl || '',
      whatsapp: p.whatsapp || '',
      contactEmail: p.contactEmail || '',
      contactPhone: p.contactPhone || '',
      seoTitle: p.seoTitle || '',
      seoDescription: p.seoDescription || '',
      seoKeywords: p.seoKeywords || '',
    };
    downloadTextFile(JSON.stringify(payload, null, 2), `${slug}-backup.json`, 'application/json');
    setNotice({ type: 'success', message: `Exported JSON backup for "${p.name}".` });
  };

  const handleDuplicate = async (p: Project) => {
    setBusyId(p.id);
    setNotice(null);
    try {
      await createProject(uid, {
        name: `${p.name} (Copy)`,
        businessName: p.businessName,
        category: p.category,
        description: p.description,
        theme: p.theme,
        pages: p.pages,
        html: p.html,
        css: p.css,
        js: p.js,
        status: 'draft',
        seoTitle: p.seoTitle,
        seoDescription: p.seoDescription,
        seoKeywords: p.seoKeywords,
      });
      await onReload();
      setNotice({ type: 'success', message: `Duplicated "${p.name}".` });
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Duplicate failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleRename = async (id: string) => {
    if (!renameVal.trim()) return;
    setBusyId(id);
    setNotice(null);
    try {
      await updateProject(id, { name: renameVal.trim() });
      setRenamingId(null);
      await onReload();
      setNotice({ type: 'success', message: 'Project renamed.' });
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Rename failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleAcceptProject = async (p: Project) => {
    setBusyId(p.id);
    setNotice(null);
    try {
      const next: Project['status'] = p.status === 'published' ? 'draft' : 'published';
      await updateProject(p.id, { status: next });
      await onReload();
      setNotice({
        type: 'success',
        message: next === 'published' ? `Marked "${p.name}" as Ready.` : `Moved "${p.name}" back to Draft.`,
      });
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Status update failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDeleteOne = async (p: Project) => {
    setBusyId(p.id);
    setNotice(null);
    try {
      await deleteOwnedDoc('projects', p.id);
      setConfirmDeleteId(null);
      await onReload();
      setNotice({ type: 'success', message: `Deleted "${p.name}".` });
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Delete failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteAll = async () => {
    if (projects.length === 0) {
      setConfirmDeleteAll(false);
      setQuery('');
      setStatusFilter('all');
      setNotice({ type: 'info', message: 'No saved projects to delete.' });
      return;
    }
    setDeletingAll(true);
    setNotice(null);
    try {
      for (const proj of projects) {
        await deleteOwnedDoc('projects', proj.id);
      }
      setConfirmDeleteAll(false);
      setQuery('');
      setStatusFilter('all');
      await onReload();
      setNotice({ type: 'success', message: 'Deleted all saved projects.' });
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Failed to delete all projects.' });
    } finally {
      setDeletingAll(false);
    }
  };

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      {/* Header matching Screenshot */}
      <div className="space-y-3 pb-4 border-b border-[var(--border-subtle)]">
        <h1 className="text-3xl sm:text-4xl font-serif font-medium tracking-tight text-[var(--text-primary)]">
          My Website Projects
        </h1>
        <p className="text-sm text-[var(--text-secondary)] max-w-2xl leading-relaxed">
          Manage saved projects, duplicate templates, download ZIP packages, or restore from JSON backup.
        </p>

        <input
          ref={restoreInputRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => void handleRestoreJson(e)}
        />

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <SubtleButton
            onClick={() => restoreInputRef.current?.click()}
            disabled={restoring}
          >
            {restoring ? <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-gold)]" /> : <Upload className="w-4 h-4 text-[var(--accent-gold)]" />}
            Restore JSON
          </SubtleButton>

          <GoldButton onClick={onCreateNew}>
            <FolderPlus className="w-4 h-4" />
            New Website
          </GoldButton>

          {confirmDeleteAll ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleDeleteAll()}
                disabled={deletingAll}
                className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-lg bg-rose-600 text-white text-sm font-semibold hover:bg-rose-500 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {deletingAll ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                Accept Delete
              </button>
              <SubtleButton onClick={() => setConfirmDeleteAll(false)} disabled={deletingAll}>
                Cancel
              </SubtleButton>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (projects.length === 0) {
                  setQuery('');
                  setStatusFilter('all');
                  setNotice({ type: 'info', message: 'No saved projects to delete.' });
                } else {
                  setConfirmDeleteAll(true);
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-lg border border-rose-500/50 bg-rose-950/40 text-sm font-semibold text-rose-200 hover:bg-rose-900/55 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
          )}
        </div>
      </div>

      {notice && <NoticeBanner type={notice.type} message={notice.message} onClose={() => setNotice(null)} />}

      {/* Search Bar matching Screenshot */}
      <div className="relative w-full">
        <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          className={`${inputCls} pl-10 pr-9`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by project title or category..."
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Status Filter Bar matching Screenshot: All / Draft / Ready / Delivered */}
      <div className="flex items-center gap-1.5 p-1.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-x-auto">
        {FILTER_TABS.map((tab) => {
          const active = statusFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[var(--accent-gold)] text-[var(--accent-gold-text)] font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Empty State or Project Cards */}
      {filtered.length === 0 ? (
        <Panel className="py-12 px-6 text-center space-y-4">
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">No matching projects found</h2>
          <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto">
            Create a new website, restore a JSON backup, or adjust your search filters.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <GoldButton onClick={onCreateNew}>
              <FolderPlus className="w-4 h-4" />
              New Website
            </GoldButton>
            {confirmDeleteAll ? (
              <>
                <button
                  type="button"
                  onClick={() => void handleDeleteAll()}
                  disabled={deletingAll}
                  className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-lg bg-rose-600 text-white text-sm font-semibold hover:bg-rose-500 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {deletingAll ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  Accept Delete
                </button>
                <SubtleButton onClick={() => setConfirmDeleteAll(false)} disabled={deletingAll}>
                  Cancel
                </SubtleButton>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (projects.length === 0) {
                    setQuery('');
                    setStatusFilter('all');
                    setNotice({ type: 'info', message: 'No saved projects to delete.' });
                  } else {
                    setConfirmDeleteAll(true);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-lg border border-rose-500/50 bg-rose-950/40 text-sm font-semibold text-rose-200 hover:bg-rose-900/55 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-4 h-4" />
                Delete
              </button>
            )}
          </div>
        </Panel>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((p) => {
            const isBusy = busyId === p.id;
            const isConfirmingDelete = confirmDeleteId === p.id;
            return (
              <Panel key={p.id} className="flex flex-col gap-3">
                <div className="space-y-1 flex-1">
                  <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                    <span className="inline-flex items-center gap-1.5">
                      <span>{p.category}</span>
                      <span>·</span>
                      <span
                        className={`font-medium ${
                          p.status === 'published'
                            ? 'text-emerald-300'
                            : p.status === 'archived'
                            ? 'text-sky-300'
                            : 'text-[var(--accent-gold)]'
                        }`}
                      >
                        {statusLabel(p.status)}
                      </span>
                    </span>
                    <span className="tabular-nums">{formatTimestamp(p.updatedAt)}</span>
                  </div>
                  {renamingId === p.id ? (
                    <div className="flex gap-1.5 pt-1">
                      <input
                        className={inputCls}
                        value={renameVal}
                        onChange={(e) => setRenameVal(e.target.value)}
                      />
                      <button
                        type="button"
                        onClick={() => void handleRename(p.id)}
                        disabled={isBusy}
                        className="px-2.5 rounded-lg bg-[var(--accent-gold)] text-black cursor-pointer disabled:opacity-50"
                        aria-label="Save name"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenamingId(null)}
                        className="px-2.5 rounded-lg border border-[var(--border-subtle)] cursor-pointer"
                        aria-label="Cancel rename"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <h3 className="text-base font-semibold text-[var(--text-primary)]">{p.name}</h3>
                  )}
                  {p.description && (
                    <p className="text-xs text-[var(--text-secondary)] line-clamp-2">{p.description}</p>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[var(--border-subtle)]">
                  <SubtleButton
                    onClick={() => setPreview(p)}
                    className="px-2.5 py-1.5 min-h-[34px] text-xs"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Preview
                  </SubtleButton>
                  <SubtleButton
                    onClick={() => onOpenProject(p, 'live-editor')}
                    className="px-2.5 py-1.5 min-h-[34px] text-xs"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    Live Edit
                  </SubtleButton>
                  <SubtleButton
                    onClick={() => onOpenProject(p, 'code-editor')}
                    className="px-2.5 py-1.5 min-h-[34px] text-xs"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Code
                  </SubtleButton>
                  <SubtleButton
                    onClick={() => void downloadProjectZip(p)}
                    className="px-2.5 py-1.5 min-h-[34px] text-xs"
                  >
                    <Download className="w-3.5 h-3.5" />
                    ZIP
                  </SubtleButton>
                  <SubtleButton
                    onClick={() => handleBackupProjectJson(p)}
                    className="px-2.5 py-1.5 min-h-[34px] text-xs"
                  >
                    <FileJson className="w-3.5 h-3.5" />
                    JSON
                  </SubtleButton>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleAcceptProject(p)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-lg border text-xs font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                      p.status === 'published'
                        ? 'bg-emerald-950/45 border-emerald-600/55 text-emerald-200 hover:bg-emerald-900/50'
                        : 'bg-[var(--accent-gold-soft)] border-[var(--accent-gold)]/55 text-[var(--accent-gold)] hover:bg-[var(--accent-gold)] hover:text-[#0c0716]'
                    }`}
                  >
                    {p.status === 'published' ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <Globe className="w-3.5 h-3.5" />
                    )}
                    {p.status === 'published' ? 'Ready ✓' : 'Mark Ready'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRenamingId(p.id);
                      setRenameVal(p.name);
                    }}
                    className="px-2 py-1 text-xs text-[var(--text-secondary)] hover:text-[#fde047] cursor-pointer"
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleDuplicate(p)}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs text-[var(--text-secondary)] hover:text-white cursor-pointer disabled:opacity-50"
                  >
                    <Copy className="w-3 h-3" />
                    Duplicate
                  </button>
                </div>

                <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-end gap-2">
                  {isConfirmingDelete ? (
                    <>
                      <span className="text-xs text-rose-200 mr-auto">Delete this project?</span>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleConfirmDeleteOne(p)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 disabled:opacity-50 cursor-pointer"
                      >
                        {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                        Accept Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        disabled={isBusy}
                        className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] hover:text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(p.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-500/45 bg-rose-950/35 text-xs font-medium text-rose-200 hover:bg-rose-900/50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  )}
                </div>
              </Panel>
            );
          })}
        </div>
      )}

      {preview && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-5xl h-[85vh] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-strong)] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3 border-b border-[var(--border-subtle)]">
              <div className="text-sm font-semibold text-[var(--text-primary)]">{preview.name}</div>
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="p-1.5 text-[var(--text-secondary)] hover:text-white cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <iframe
              title={preview.name}
              sandbox="allow-scripts"
              srcDoc={buildSrcDocPreview(preview.html, preview.css, preview.js, preview.name)}
              className="w-full flex-1 bg-[#0a0612]"
            />
          </div>
        </div>
      )}
    </div>
  );
}
