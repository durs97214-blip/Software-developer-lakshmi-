import React from 'react';
import {
  LayoutDashboard,
  LayoutGrid,
  PlusSquare,
  Sparkles,
  SlidersHorizontal,
  Code2,
  FolderKanban,
  Download,
  SearchCheck,
  MapPin,
  Server,
  ShieldCheck,
  Smartphone,
  Store,
  Users,
  MailCheck,
  Settings,
  X,
  LogOut,
  Globe,
} from 'lucide-react';
import { NAV_ITEMS, GROUP_LABELS, UI_TEXT, type NavItemDef } from '../lib/i18n';
import type { Language, NavId } from '../types';

const ICONS: Record<NavId, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  'free-templates': LayoutGrid,
  create: PlusSquare,
  'ai-generator': Sparkles,
  'live-editor': SlidersHorizontal,
  'code-editor': Code2,
  projects: FolderKanban,
  download: Download,
  seo: SearchCheck,
  gbp: MapPin,
  hosting: Server,
  ssl: ShieldCheck,
  android: Smartphone,
  'play-store': Store,
  customers: Users,
  emails: MailCheck,
  settings: Settings,
};

const GROUPS: NavItemDef['group'][] = ['studio', 'design', 'growth', 'mobile', 'clients'];

export function Sidebar({
  active,
  onSelect,
  mobileOpen,
  onCloseMobile,
  brandName,
  logoUrl,
  lang,
  onToggleLang,
  userEmail,
  onSignOut,
}: {
  active: NavId;
  onSelect: (id: NavId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  brandName: string;
  logoUrl?: string;
  lang: Language;
  onToggleLang: () => void;
  userEmail: string;
  onSignOut: () => void;
}) {
  const t = UI_TEXT[lang];

  const content = (
    <div className="flex flex-col h-full bg-[var(--bg-sidebar)] border-r border-[var(--border-subtle)] text-[var(--text-primary)]">
      <div className="flex items-center justify-between gap-2 px-4 py-4 border-b border-[var(--border-subtle)] shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelect('dashboard');
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
        >
          {logoUrl ? (
            <img src={logoUrl} alt={brandName} referrerPolicy="no-referrer" className="w-8 h-8 rounded-lg object-cover shrink-0 border border-[var(--accent-gold)]/40" />
          ) : (
            <div className="w-8 h-8 rounded-lg bg-[var(--accent-gold)] text-[var(--accent-gold-text)] flex items-center justify-center shrink-0">
              <Code2 className="w-4 h-4" />
            </div>
          )}
          <span className="font-display text-sm font-semibold truncate">{brandName || 'Software Developer Lakshmi'}</span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-white cursor-pointer"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Main navigation">
        {GROUPS.map((group) => {
          const items = NAV_ITEMS.filter((i) => i.group === group);
          return (
            <div key={group} className="space-y-1">
              <div className="px-2.5 pb-1 text-[11px] font-medium text-[var(--text-muted)] tracking-wide">
                {GROUP_LABELS[group][lang]}
              </div>
              {items.map((item) => {
                const Icon = ICONS[item.id];
                const isActive = active === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelect(item.id);
                      onCloseMobile();
                    }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 min-h-[38px] rounded-lg text-sm transition-colors text-left cursor-pointer ${
                      isActive
                        ? 'bg-[var(--accent-gold-soft)] text-[#fde047] font-medium'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[var(--accent-gold)]' : 'text-[var(--text-muted)]'}`} />
                    <span className="truncate">{lang === 'te' ? item.labelTe : item.labelEn}</span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>

      <div className="p-3 border-t border-[var(--border-subtle)] space-y-2 shrink-0">
        <button
          type="button"
          onClick={onToggleLang}
          className="w-full flex items-center justify-between gap-2 px-3 py-2 min-h-[38px] rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--accent-gold)]/50 hover:text-[#fde047] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Globe className="w-3.5 h-3.5 text-[var(--accent-gold)]" />
            <span>{lang === 'en' ? 'Language' : 'భాష'}</span>
          </span>
          <span className="text-[var(--text-primary)]">{lang === 'en' ? 'EN / తెలుగు' : 'తెలుగు / EN'}</span>
        </button>

        <div className="flex items-center justify-between gap-2 px-2 py-1">
          <span className="text-xs text-[var(--text-muted)] truncate min-w-0">{userEmail}</span>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] hover:text-rose-300 shrink-0 cursor-pointer"
            title={t.signOut}
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t.signOut}</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-[264px] shrink-0 h-screen sticky top-0">
        {content}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70" onClick={onCloseMobile} />
          <aside className="relative z-10 w-[280px] max-w-[85vw] h-full">{content}</aside>
        </div>
      )}
    </>
  );
}
