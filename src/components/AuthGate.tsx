import { useState } from 'react';
import { Code2, Globe, ShieldCheck, Layers } from 'lucide-react';
import { GENERATED_IMAGES } from '../lib/templates';
import type { Language } from '../types';

export function AuthGate({
  onSignIn,
  isSigningIn,
  error,
  lang,
  onToggleLang,
}: {
  onSignIn: () => void;
  isSigningIn: boolean;
  error: string | null;
  lang: Language;
  onToggleLang: () => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] grid lg:grid-cols-2">
      <div className="flex flex-col justify-between p-6 sm:p-12 lg:p-16">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[var(--accent-gold)] text-[var(--accent-gold-text)] flex items-center justify-center shrink-0">
              <Code2 className="w-5 h-5" />
            </div>
            <span className="font-display font-semibold text-base tracking-tight whitespace-nowrap truncate">
              Software Developer Lakshmi
            </span>
          </div>
          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:text-[#fde047] hover:border-[var(--accent-gold)]/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" />
            {lang === 'en' ? 'తెలుగు' : 'English'}
          </button>
        </div>

        <div className="my-12 max-w-lg space-y-6">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-semibold leading-tight tracking-tight">
            {lang === 'en'
              ? 'Build, verify, and deliver complete web platforms.'
              : 'పూర్తి స్థాయి వెబ్ ప్లాట్‌ఫారమ్‌లను నిర్మించి, ధృవీకరించి, డెలివరీ చేయండి.'}
          </h1>
          <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
            {lang === 'en'
              ? 'Sign in with Google to save your websites, AI generations, customer delivery records, SSL inspections, email logs, and Android app configurations securely in your private cloud workspace.'
              : 'మీ వెబ్‌సైట్‌లు, AI డిజైన్‌లు, కస్టమర్ డెలివరీ రికార్డులు, SSL చెక్‌లు, ఈమెయిల్ లాగ్స్ మరియు ఆండ్రాయిడ్ కాన్ఫిగరేషన్లను సురక్షితంగా సేవ్ చేయడానికి Google తో సైన్ ఇన్ చేయండి.'}
          </p>

          <div className="space-y-3 pt-1">
            <div className="flex items-center gap-2.5 text-sm text-[var(--text-secondary)]">
              <Layers className="w-4 h-4 text-[var(--accent-gold)] shrink-0" />
              <span>15 integrated developer workspaces in English and Telugu</span>
            </div>
            <div className="flex items-center gap-2.5 text-sm text-[var(--text-secondary)]">
              <ShieldCheck className="w-4 h-4 text-[var(--accent-gold)] shrink-0" />
              <span>Private Firestore storage, live SSL & SEO verification</span>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-700/60 bg-rose-950/50 px-4 py-3 text-sm text-rose-200">
              {error}
            </div>
          )}

          <div className="pt-2">
            <button
              type="button"
              disabled={isSigningIn}
              onClick={onSignIn}
              className="inline-flex items-center justify-center gap-3 w-full sm:w-auto px-6 py-3 min-h-[48px] rounded-lg bg-white text-[#1f1f1f] font-medium text-sm hover:bg-neutral-100 disabled:opacity-60 transition-colors cursor-pointer"
            >
              <svg viewBox="0 0 48 48" className="w-5 h-5 shrink-0" aria-hidden="true">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
              </svg>
              <span>{isSigningIn ? 'Connecting…' : 'Sign in with Google'}</span>
            </button>
          </div>
        </div>

        <p className="text-xs text-[var(--text-muted)]">
          Software Developer Lakshmi · Independent Developer Studio
        </p>
      </div>

      <div className="hidden lg:block relative overflow-hidden bg-[var(--bg-sidebar)] border-l border-[var(--border-subtle)]">
        {!imgFailed ? (
          <img
            src={GENERATED_IMAGES.heroPlatform}
            alt="Software Developer Lakshmi architectural workspace"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#1f1038] via-[#0d0719] to-[#2e200a]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#090510]/90 via-[#090510]/30 to-transparent" />
        <div className="absolute bottom-10 left-10 right-10">
          <div className="flex items-center gap-4">
            <img
              src={GENERATED_IMAGES.avatar}
              alt="Lakshmi Founder Portrait"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-full object-cover border border-[#eab308]/50 shrink-0"
            />
            <div>
              <div className="text-sm font-semibold text-white">Software Developer Lakshmi</div>
              <div className="text-xs text-[#d6cbe6]">Web Engineering · Ecommerce · Android Starter Studio</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
