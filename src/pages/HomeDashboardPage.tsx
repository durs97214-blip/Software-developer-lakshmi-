import { useMemo, useState } from 'react';
import {
  Plus,
  Sparkles,
  Code2,
  Palette,
  Folder,
  Layers,
  Download,
  Users,
  ArrowUpRight,
  Smartphone,
  SlidersHorizontal,
  SearchCheck,
  Edit3,
  Trash2,
  Loader2,
  Check,
  LayoutGrid,
  ExternalLink,
} from 'lucide-react';
import { Panel, GoldButton, SubtleButton, NoticeBanner } from '../components/ui';
import { LiveWebsiteCheckerCard } from '../components/LiveWebsiteCheckerCard';
import { DashboardTestingPanel } from '../components/DashboardTestingPanel';
import { AuditComparisonPanel } from '../components/AuditComparisonPanel';
import { MotionSitesTemplateSystem } from '../components/MotionSitesTemplateSystem';
import { deleteOwnedDoc } from '../lib/firestoreService';
import { downloadProjectZip } from '../lib/zipExport';
import type {
  CustomerRecord,
  DashboardColor,
  Language,
  NavId,
  Project,
  ServerHealth,
} from '../types';

const DASH_COLORS: { id: DashboardColor; label: string; dot: string; dot2?: string }[] = [
  { id: 'purple', label: 'Purple & Yellow', dot: '#a855f7', dot2: '#eab308' },
  { id: 'purple-red', label: 'Purple & Red', dot: '#9333ea', dot2: '#e11d48' },
  { id: 'green-yellow', label: 'Green & Yellow', dot: '#16a34a', dot2: '#facc15' },
  { id: 'grey-brown', label: 'Grey & Brown', dot: '#6b7280', dot2: '#c08552' },
  { id: 'sapphire', label: 'Royal Sapphire', dot: '#3b82f6' },
  { id: 'emerald', label: 'Emerald Teal', dot: '#10b981' },
  { id: 'crimson', label: 'Crimson Rose', dot: '#f43f5e' },
];

export function HomeDashboardPage({
  uid,
  health,
  lang,
  projects,
  customers,
  activeProject,
  dashColor,
  autoDashColor,
  downloadCount,
  onChangeDashColor,
  onToggleAutoDashColor,
  onResetDashColor,
  onNavigate,
  onOpenProject,
  onIncrementDownload,
  onReload,
  onClearActiveProject,
}: {
  uid: string;
  health?: ServerHealth | null;
  lang: Language;
  projects: Project[];
  customers: CustomerRecord[];
  activeProject: Project | null;
  dashColor: DashboardColor;
  autoDashColor: boolean;
  downloadCount: number;
  onChangeDashColor: (next: DashboardColor) => void;
  onToggleAutoDashColor: () => void;
  onResetDashColor: () => void;
  onNavigate: (id: NavId) => void;
  onOpenProject: (proj: Project, target: 'live-editor' | 'code-editor') => void;
  onIncrementDownload: () => void;
  onReload: () => Promise<void>;
  onClearActiveProject: () => void;
}) {
  const [deletingActive, setDeletingActive] = useState(false);
  const [confirmDeleteAllRecent, setConfirmDeleteAllRecent] = useState(false);
  const [confirmDeleteRecentId, setConfirmDeleteRecentId] = useState<string | null>(null);
  const [deletingRecent, setDeletingRecent] = useState(false);
  const [dashNotice, setDashNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  const publishedCount = useMemo(
    () => projects.filter((p) => p.status === 'published').length,
    [projects]
  );

  const highlightedProject = activeProject || projects[0] || null;
  const recentProjects = projects.slice(0, 6);

  const handleDeleteActiveProject = async () => {
    if (!highlightedProject) {
      setDashNotice({ type: 'info', message: 'No active project to delete.' });
      return;
    }
    setDeletingActive(true);
    setDashNotice(null);
    try {
      const removedName = highlightedProject.name;
      await deleteOwnedDoc('projects', highlightedProject.id);
      if (activeProject?.id === highlightedProject.id) {
        onClearActiveProject();
      }
      await onReload();
      setDashNotice({ type: 'success', message: `Deleted "${removedName}".` });
    } catch (err) {
      setDashNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to delete active project.',
      });
    } finally {
      setDeletingActive(false);
    }
  };

  const handleDeleteRecentProject = async (proj: Project) => {
    setDeletingRecent(true);
    setDashNotice(null);
    try {
      await deleteOwnedDoc('projects', proj.id);
      if (activeProject?.id === proj.id) {
        onClearActiveProject();
      }
      setConfirmDeleteRecentId(null);
      await onReload();
      setDashNotice({ type: 'success', message: `Deleted "${proj.name}".` });
    } catch (err) {
      setDashNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to delete project.',
      });
    } finally {
      setDeletingRecent(false);
    }
  };

  const handleDeleteAllRecent = async () => {
    if (projects.length === 0) {
      setConfirmDeleteAllRecent(false);
      setDashNotice({ type: 'info', message: 'No saved websites to delete.' });
      return;
    }
    setDeletingRecent(true);
    setDashNotice(null);
    try {
      for (const proj of projects) {
        await deleteOwnedDoc('projects', proj.id);
      }
      onClearActiveProject();
      setConfirmDeleteAllRecent(false);
      await onReload();
      setDashNotice({ type: 'success', message: 'Deleted all saved websites.' });
    } catch (err) {
      setDashNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to delete saved websites.',
      });
    } finally {
      setDeletingRecent(false);
    }
  };

  const featureShortcuts: {
    id: NavId;
    icon: typeof SlidersHorizontal;
    iconBg: string;
    title: string;
    desc: string;
  }[] = [
    {
      id: 'live-editor',
      icon: SlidersHorizontal,
      iconBg: 'bg-amber-500/15 text-[var(--accent-gold)] border-amber-400/30',
      title: lang === 'te' ? 'లైవ్ వెబ్‌సైట్ ఎడిటర్' : 'Live Website Editor',
      desc: 'Customize text, colors, sections, and preview changes across desktop and mobile screens.',
    },
    {
      id: 'seo',
      icon: SearchCheck,
      iconBg: 'bg-violet-500/15 text-violet-300 border-violet-400/30',
      title: lang === 'te' ? 'SEO & గూగుల్ టూల్స్' : 'SEO & Google Tools',
      desc: 'Audit titles, descriptions, sitemaps, robots.txt, and Google Search readiness.',
    },
    {
      id: 'android',
      icon: Smartphone,
      iconBg: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-400/30',
      title: lang === 'te' ? 'ఆండ్రాయిడ్ యాప్ బిల్డర్' : 'Android App Builder',
      desc: 'Export an Android Studio Kotlin WebView project with offline HTML fallback and Play Store guides.',
    },
    {
      id: 'customers',
      icon: Users,
      iconBg: 'bg-purple-500/15 text-purple-200 border-purple-400/30',
      title: lang === 'te' ? 'కస్టమర్ డెలివరీ సిస్టమ్' : 'Customer Delivery System',
      desc: 'Track client contacts, project handover notes, manual payment status, and download client ZIPs.',
    },
  ];

  return (
    <div className="space-y-5">
      {dashNotice && (
        <NoticeBanner
          type={dashNotice.type}
          message={dashNotice.message}
          onClose={() => setDashNotice(null)}
        />
      )}
      {/* Hero Banner Card */}
      <section className="rounded-2xl border border-[var(--border-strong)] bg-gradient-to-br from-[var(--bg-elevated)] via-[var(--bg-surface)] to-[var(--bg-canvas)] p-6 sm:p-8 space-y-5">
        <div className="space-y-3 max-w-2xl">
          <p className="text-xs sm:text-sm font-semibold text-[var(--accent-gold)] tracking-wide">
            {lang === 'te'
              ? 'AI వెబ్‌సైట్ బిల్డర్ · SEO & హోస్టింగ్ · ఆండ్రాయిడ్ యాప్ బిల్డర్'
              : 'AI Website Builder · Live Editor · Android App Builder'}
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl lg:text-[42px] font-semibold leading-[1.12] tracking-tight text-[var(--text-primary)]">
            {lang === 'te'
              ? 'బిజినెస్ వెబ్‌సైట్‌లు & ఆండ్రాయిడ్ యాప్‌లను నిర్మించండి'
              : 'Build Business Websites & Android Apps Faster'}
          </h1>
          <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed max-w-xl">
            Enter business details, generate conversion-ready websites with AI, customize in the Live Editor, download complete standalone ZIP packages, and prepare Android Play Store releases.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 pt-1">
          <GoldButton
            onClick={() => onNavigate('create')}
            className="w-full sm:w-auto min-h-[44px]"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            Create Website
          </GoldButton>
          <SubtleButton
            onClick={() => onNavigate('ai-generator')}
            className="w-full sm:w-auto min-h-[44px]"
          >
            <Sparkles className="w-4 h-4 text-[var(--accent-gold)]" />
            Generate with AI
          </SubtleButton>
          <SubtleButton
            onClick={() => onNavigate('code-editor')}
            className="w-full sm:w-auto min-h-[44px]"
          >
            <Code2 className="w-4 h-4 text-[var(--accent-gold)]" />
            HTML Code Editor
          </SubtleButton>
          <SubtleButton
            onClick={() => onNavigate('free-templates')}
            className="w-full sm:w-auto min-h-[44px]"
          >
            <LayoutGrid className="w-4 h-4 text-[var(--accent-gold)]" />
            Free Templates
          </SubtleButton>
          <a
            href="https://motionsites.ai/"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[44px] rounded-lg border border-[var(--accent-gold)]/55 bg-[var(--bg-elevated)] text-sm font-medium text-[var(--accent-gold)] hover:border-[var(--accent-gold)] transition-colors whitespace-nowrap"
          >
            <span>MotionSites.ai</span>
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>

        {/* Dashboard Colour Switcher */}
        <div className="rounded-xl bg-[var(--bg-canvas)]/75 border border-[var(--border-subtle)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
              <Palette className="w-4 h-4 text-[var(--accent-gold)]" />
              <span>Dashboard Colour</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onToggleAutoDashColor}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  autoDashColor
                    ? 'bg-[var(--accent-gold)] border-[var(--accent-gold)] text-[var(--accent-gold-text)]'
                    : 'bg-[var(--bg-surface)] border-[var(--accent-gold)]/55 text-[var(--accent-gold)] hover:bg-[var(--bg-elevated)]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                {autoDashColor ? 'Auto Change: ON' : 'Auto Change: OFF'}
              </button>
              <button
                type="button"
                onClick={onResetDashColor}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-500/45 bg-rose-950/35 text-xs font-medium text-rose-200 hover:bg-rose-900/55 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Reset
              </button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {DASH_COLORS.map((c) => {
              const active = dashColor === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onChangeDashColor(c.id)}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[var(--bg-elevated)] border-[var(--accent-gold)] text-[var(--text-primary)]'
                      : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent-gold)]/50'
                  }`}
                >
                  <span className="inline-flex items-center -space-x-1 shrink-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-black/30"
                      style={{ backgroundColor: c.dot }}
                    />
                    {c.dot2 && (
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-black/30"
                        style={{ backgroundColor: c.dot2 }}
                      />
                    )}
                  </span>
                  {c.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 2x2 / 4-col KPI Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs sm:text-sm text-[var(--text-secondary)] leading-snug">
              Total Websites
            </span>
            <span className="w-9 h-9 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
              <Folder className="w-4 h-4 text-[var(--text-secondary)]" />
            </span>
          </div>
          <div>
            <div className="text-3xl font-bold tabular-nums text-[var(--text-primary)]">
              {projects.length}
            </div>
            <div className="mt-1 text-xs text-[var(--text-muted)]">
              {publishedCount} ready
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--accent-gold)]/45 p-4 sm:p-5 flex flex-col justify-between gap-4 hover:border-[var(--accent-gold)] transition-colors">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs sm:text-sm text-[var(--text-secondary)] leading-snug">
              Active Project
            </span>
            <span className="w-9 h-9 rounded-xl bg-[var(--accent-gold-soft)] border border-[var(--accent-gold)]/35 flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4 text-[var(--accent-gold)]" />
            </span>
          </div>
          <div className="min-w-0 space-y-2.5">
            <div className="text-sm font-semibold text-[var(--accent-gold)] truncate">
              {highlightedProject ? highlightedProject.name : 'No project yet'}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onNavigate('live-editor')}
                className="inline-flex items-center gap-1 text-xs text-[var(--text-primary)] hover:text-[var(--accent-gold)] cursor-pointer whitespace-nowrap"
              >
                <span>Open Live Editor</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteActiveProject()}
                disabled={deletingActive}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-rose-500/45 bg-rose-950/35 text-[11px] font-medium text-rose-200 hover:bg-rose-900/50 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                {deletingActive ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Trash2 className="w-3 h-3" />
                )}
                <span>Delete</span>
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs sm:text-sm text-[var(--text-secondary)] leading-snug">
              Total Downloads
            </span>
            <span className="w-9 h-9 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
              <Download className="w-4 h-4 text-[var(--text-secondary)]" />
            </span>
          </div>
          <div>
            <div className="text-3xl font-bold tabular-nums text-[var(--text-primary)]">
              {downloadCount}
            </div>
            <div className="mt-1 text-xs text-[var(--text-muted)]">
              HTML · ZIP · Android
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('customers')}
          className="text-left rounded-2xl bg-[var(--bg-surface)] border border-[var(--accent-gold)]/45 p-4 sm:p-5 flex flex-col justify-between gap-4 hover:border-[var(--accent-gold)] transition-colors cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs sm:text-sm text-[var(--text-secondary)] leading-snug">
              Customers
            </span>
            <span className="w-9 h-9 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
              <Users className="w-4 h-4 text-[var(--text-secondary)]" />
            </span>
          </div>
          <div>
            <div className="text-3xl font-bold tabular-nums text-[var(--text-primary)]">
              {customers.length}
            </div>
            <div className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-gold)]">
              <span>Manage deliveries</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </div>
          </div>
        </button>
      </div>

      {/* Live Website Active & Google Search Checker (with Delete option) */}
      <LiveWebsiteCheckerCard onNavigate={onNavigate} />

      {/* Live Website Testing Panel (Red / Green · YES / NO) */}
      <DashboardTestingPanel
        projects={projects}
        health={health}
        defaultUrl={highlightedProject?.liveUrl || ''}
      />

      {/* MotionSites Same-Screen Free Template System & Real AI Customizer */}
      <MotionSitesTemplateSystem
        uid={uid}
        health={health}
        onNavigate={onNavigate}
        onOpenProject={onOpenProject}
        onReload={onReload}
        onIncrementDownload={onIncrementDownload}
      />

      {/* Real Automatic Website Audit & Crawl Comparison (synced with SEO & Google Tools) */}
      <AuditComparisonPanel defaultUrl={highlightedProject?.liveUrl || ''} />

      {/* Feature Shortcut Cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {featureShortcuts.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => onNavigate(card.id)}
              className="text-left rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-3 hover:border-[var(--accent-gold)]/55 transition-colors cursor-pointer"
            >
              <span
                className={`w-10 h-10 rounded-xl border flex items-center justify-center ${card.iconBg}`}
              >
                <Icon className="w-5 h-5" />
              </span>
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-[var(--text-primary)]">
                  {card.title}
                </h3>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {card.desc}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Recent Website Projects */}
      <Panel className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">
              Recent Website Projects
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Select any project to edit live, optimize SEO, or export files.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-start sm:self-auto">
            {confirmDeleteAllRecent ? (
              <>
                <button
                  type="button"
                  disabled={deletingRecent}
                  onClick={() => void handleDeleteAllRecent()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {deletingRecent ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  Accept Delete
                </button>
                <button
                  type="button"
                  disabled={deletingRecent}
                  onClick={() => setConfirmDeleteAllRecent(false)}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] hover:text-white cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (projects.length === 0) {
                    setDashNotice({ type: 'info', message: 'No saved websites to delete.' });
                  } else {
                    setConfirmDeleteAllRecent(true);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-500/45 bg-rose-950/35 text-xs font-semibold text-rose-200 hover:bg-rose-900/50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('projects')}
              className="text-xs font-semibold text-[var(--accent-gold)] hover:underline whitespace-nowrap cursor-pointer shrink-0"
            >
              View All
            </button>
          </div>
        </div>

        {recentProjects.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)]/70 p-8 text-center space-y-2">
            <Folder className="w-8 h-8 text-[var(--text-muted)] mx-auto" />
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              No saved websites yet
            </h3>
            <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto leading-relaxed">
              Your saved websites will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {recentProjects.map((proj) => {
              const isConfirming = confirmDeleteRecentId === proj.id;
              return (
                <div
                  key={proj.id}
                  className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[var(--text-primary)] truncate">
                        {proj.name}
                      </h3>
                      <span className="text-[11px] uppercase tracking-wide text-[var(--accent-gold)] shrink-0">
                        {proj.status}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-muted)] truncate">
                      {proj.category || 'Business Website'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <SubtleButton
                      onClick={() => onOpenProject(proj, 'live-editor')}
                      className="text-xs min-h-[34px] px-2.5 py-1 flex-1"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      Live Editor
                    </SubtleButton>
                    <SubtleButton
                      onClick={() => onOpenProject(proj, 'code-editor')}
                      className="text-xs min-h-[34px] px-2.5 py-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Code
                    </SubtleButton>
                    <SubtleButton
                      onClick={async () => {
                        await downloadProjectZip(proj);
                        onIncrementDownload();
                      }}
                      className="text-xs min-h-[34px] px-2.5 py-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      ZIP
                    </SubtleButton>
                  </div>
                  <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-end gap-2">
                    {isConfirming ? (
                      <>
                        <span className="text-[11px] text-rose-200 mr-auto">Delete?</span>
                        <button
                          type="button"
                          disabled={deletingRecent}
                          onClick={() => void handleDeleteRecentProject(proj)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-600 text-white text-[11px] font-semibold hover:bg-rose-500 disabled:opacity-50 cursor-pointer"
                        >
                          {deletingRecent ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Check className="w-3 h-3" />
                          )}
                          Accept Delete
                        </button>
                        <button
                          type="button"
                          disabled={deletingRecent}
                          onClick={() => setConfirmDeleteRecentId(null)}
                          className="px-2 py-1 rounded-md border border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)] hover:text-white cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteRecentId(proj.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-rose-500/45 bg-rose-950/35 text-[11px] font-medium text-rose-200 hover:bg-rose-900/50 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Panel>
    </div>
  );
}
