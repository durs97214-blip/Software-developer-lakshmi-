import React, { useCallback, useEffect, useState } from 'react';
import {
  Rocket,
  ExternalLink,
  Copy,
  Trash2,
  Check,
  Loader2,
  CheckCircle2,
  Globe,
} from 'lucide-react';
import { Panel, GoldButton, SubtleButton, FieldLabel, NoticeBanner, inputCls } from './ui';
import { auth } from '../lib/firebase';
import { updateProject } from '../lib/firestoreService';
import type { Project } from '../types';

interface PublishedSiteEntry {
  slug: string;
  title: string;
  path: string;
  updatedAt: string;
}

function toSlug(raw: string): string {
  return (
    raw
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'my-website'
  );
}

export function InstantPublishPanel({
  projects,
  onReload,
}: {
  projects: Project[];
  onReload: () => Promise<void>;
}) {
  const [selectedId, setSelectedId] = useState<string>(projects[0]?.id || '');
  const [slug, setSlug] = useState<string>(projects[0] ? toSlug(projects[0].name) : '');
  const [publishing, setPublishing] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [deletingSlug, setDeletingSlug] = useState<string | null>(null);
  const [confirmDeleteSlug, setConfirmDeleteSlug] = useState<string | null>(null);
  const [liveSites, setLiveSites] = useState<PublishedSiteEntry[]>([]);
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  const selectedProject = projects.find((p) => p.id === selectedId) || projects[0] || null;

  useEffect(() => {
    if (selectedProject && !selectedId) {
      setSelectedId(selectedProject.id);
      setSlug(toSlug(selectedProject.name));
    }
  }, [selectedProject, selectedId]);

  const fetchMyPublishedSites = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) return;
    setLoadingList(true);
    try {
      const token = await user.getIdToken();
      const resp = await fetch('/api/publish-site/mine', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) return;
      const data = (await resp.json()) as { ok?: boolean; sites?: PublishedSiteEntry[] };
      if (data.ok && Array.isArray(data.sites)) {
        setLiveSites(data.sites);
      }
    } catch {
      // ignore initial list errors gracefully
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    void fetchMyPublishedSites();
  }, [fetchMyPublishedSites]);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const previewUrl = `${origin}/sites/${toSlug(slug)}`;

  const handlePublish = async () => {
    if (!selectedProject) {
      setNotice({ type: 'error', message: 'Create or save a website project first before publishing.' });
      return;
    }
    const user = auth.currentUser;
    if (!user) {
      setNotice({ type: 'error', message: 'Please sign in with Google first.' });
      return;
    }
    const cleanSlug = toSlug(slug || selectedProject.name);
    if (!selectedProject.html?.trim()) {
      setNotice({ type: 'error', message: 'This project has empty HTML. Generate or edit content first.' });
      return;
    }

    setPublishing(true);
    setNotice(null);
    try {
      const token = await user.getIdToken();
      const resp = await fetch('/api/publish-site', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          slug: cleanSlug,
          title: selectedProject.name,
          seoTitle: selectedProject.seoTitle || selectedProject.name,
          seoDescription: selectedProject.seoDescription || selectedProject.description || '',
          seoKeywords: selectedProject.seoKeywords || '',
          html: selectedProject.html,
          css: selectedProject.css || '',
          js: selectedProject.js || '',
        }),
      });
      const data = (await resp.json()) as { ok?: boolean; error?: string; slug?: string; path?: string };
      if (!resp.ok || !data.ok || !data.path) {
        throw new Error(data.error || 'Could not publish website.');
      }

      const fullLiveUrl = `${origin}${data.path}`;
      await updateProject(selectedProject.id, {
        status: 'published',
        liveUrl: fullLiveUrl,
      });
      await Promise.all([onReload(), fetchMyPublishedSites()]);
      setSlug(data.slug || cleanSlug);
      setNotice({
        type: 'success',
        message: `Published live! Your website URL is now active: ${fullLiveUrl}`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Automatic publishing failed.',
      });
    } finally {
      setPublishing(false);
    }
  };

  const handleDeletePublished = async (targetSlug: string) => {
    const user = auth.currentUser;
    if (!user) return;
    setDeletingSlug(targetSlug);
    setNotice(null);
    try {
      const token = await user.getIdToken();
      const resp = await fetch('/api/publish-site/delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ slug: targetSlug }),
      });
      const data = (await resp.json()) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'Could not delete published site.');
      }
      setLiveSites((prev) => prev.filter((s) => s.slug !== targetSlug));
      setNotice({ type: 'info', message: `Removed live URL /sites/${targetSlug}.` });
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Delete failed.',
      });
    } finally {
      setDeletingSlug(null);
      setConfirmDeleteSlug(null);
    }
  };

  const handleCopyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setNotice({ type: 'success', message: `Copied live URL: ${url}` });
    } catch {
      setNotice({ type: 'info', message: `Copy manually: ${url}` });
    }
  };

  return (
    <Panel className="space-y-4 border-[var(--accent-gold)]/55">
      <div className="space-y-1">
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-300">
          <Rocket className="w-4 h-4 shrink-0" />
          <span>Instant Live Publishing · No Extra Quota Required</span>
        </div>
        <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[var(--text-primary)] leading-snug">
          Publish Automatic Live URL
        </h2>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
          Publish any saved website project directly to a real, isolated live link on this studio server and save the confirmed URL automatically to your project.
        </p>
      </div>

      {notice && <NoticeBanner type={notice.type} message={notice.message} onClose={() => setNotice(null)} />}

      {projects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 text-xs text-[var(--text-muted)]">
          Create or save a website first (via Free Templates, AI Generator, or Create Website) to publish an automatic live URL.
        </div>
      ) : (
        <div className="grid md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5">
            <FieldLabel htmlFor="auto-pub-proj">Website Project</FieldLabel>
            <select
              id="auto-pub-proj"
              className={inputCls}
              value={selectedProject?.id || ''}
              onChange={(e) => {
                const next = projects.find((p) => p.id === e.target.value);
                setSelectedId(e.target.value);
                if (next) setSlug(toSlug(next.name));
              }}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-4">
            <FieldLabel htmlFor="auto-pub-slug">URL Link Name</FieldLabel>
            <input
              id="auto-pub-slug"
              className={`${inputCls} font-mono`}
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="my-business-site"
            />
          </div>
          <div className="md:col-span-3">
            <GoldButton
              onClick={() => void handlePublish()}
              disabled={publishing}
              className="w-full min-h-[42px]"
            >
              {publishing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Rocket className="w-4 h-4" />}
              {publishing ? 'Publishing…' : 'Publish URL'}
            </GoldButton>
          </div>
        </div>
      )}

      {projects.length > 0 && (
        <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[var(--text-secondary)]">Target Automatic URL:</span>
          <span className="font-mono text-[var(--accent-gold)] break-all">{previewUrl}</span>
        </div>
      )}

      {/* Active Published URLs list */}
      <div className="space-y-2.5 pt-1">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Your Active Published URLs ({liveSites.length})
          </h3>
          {loadingList && <Loader2 className="w-3.5 h-3.5 text-[var(--accent-gold)] animate-spin" />}
        </div>

        {liveSites.length === 0 ? (
          <div className="text-xs text-[var(--text-muted)] py-2">
            No websites published yet. Pick a project above and click Publish URL.
          </div>
        ) : (
          <div className="space-y-2">
            {liveSites.map((site) => {
              const fullUrl = `${origin}${site.path}`;
              const isConfirming = confirmDeleteSlug === site.slug;
              return (
                <div
                  key={site.slug}
                  className="rounded-xl border border-emerald-500/45 bg-emerald-950/20 px-3.5 py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span className="truncate">{site.title}</span>
                    </div>
                    <div className="font-mono text-xs text-emerald-200 break-all">{fullUrl}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <a
                      href={site.path}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white whitespace-nowrap"
                    >
                      <Globe className="w-3.5 h-3.5" />
                      Open Live
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <SubtleButton
                      onClick={() => void handleCopyUrl(fullUrl)}
                      className="!min-h-[34px] !px-2.5 !text-xs"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Copy
                    </SubtleButton>
                    {isConfirming ? (
                      <>
                        <button
                          type="button"
                          disabled={deletingSlug === site.slug}
                          onClick={() => void handleDeletePublished(site.slug)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 cursor-pointer disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Accept Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSlug(null)}
                          className="px-2.5 py-1.5 min-h-[34px] rounded-lg border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] hover:text-white cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSlug(site.slug)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-lg border border-rose-500/45 bg-rose-950/35 text-xs font-medium text-rose-200 hover:bg-rose-900/50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
        Note: Instant URLs are served directly from this studio server inside an isolated sandbox. For a permanent custom domain or external static copy, use Download ZIP below and upload to Netlify Drop, Cloudflare Pages, or GoogieHost.
      </p>
    </Panel>
  );
}
