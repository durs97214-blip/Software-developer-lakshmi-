import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Lock,
  Download,
  Radio,
  Globe,
  Copy,
  AlertCircle,
  Server,
  ExternalLink,
  Search,
  Loader2,
  Trash2,
  Check,
  Upload,
} from 'lucide-react';
import {
  Panel,
  GoldButton,
  SubtleButton,
  FieldLabel,
  NoticeBanner,
  inputCls,
} from '../components/ui';
import { InstantPublishPanel } from '../components/InstantPublishPanel';
import {
  createDeployment,
  createProject,
  deleteOwnedDoc,
  updateProject,
} from '../lib/firestoreService';
import { downloadProjectZip, downloadTextFile } from '../lib/zipExport';
import type { DeploymentRecord, NavId, Project } from '../types';

type HostingTab = 'free-hosting' | 'free-subdomains' | 'paid-domains' | 'connect-dns';

interface DnsResult {
  domain: string;
  resolved: boolean;
  aRecords: string[];
  cnameRecords: string[];
  txtRecords: string[];
}

interface PublishChecklist {
  zipExported: boolean;
  uploadedToHost: boolean;
  dnsAdded: boolean;
  httpsVerified: boolean;
}

const CHECKLIST_KEY = 'lakshmi_publish_checklist_v1';

function loadChecklistMap(): Record<string, PublishChecklist> {
  try {
    const raw = localStorage.getItem(CHECKLIST_KEY);
    return raw ? (JSON.parse(raw) as Record<string, PublishChecklist>) : {};
  } catch {
    return {};
  }
}

function saveChecklistMap(map: Record<string, PublishChecklist>) {
  try {
    localStorage.setItem(CHECKLIST_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function toSlug(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 50) || 'my-business-site'
  );
}

const FREE_PROVIDERS = [
  {
    id: 'netlify',
    name: 'Netlify Drop',
    badge: 'FREE',
    desc: 'Fastest for beginners — drag & drop your unzipped folder in 60 seconds',
    subdomainSuffix: '.netlify.app',
    ssl: "Free Automatic HTTPS (Let's Encrypt)",
    url: 'https://app.netlify.com/drop',
    dnsHint: 'Point @ A record to 75.2.60.5 and www CNAME to your-site.netlify.app',
  },
  {
    id: 'vercel',
    name: 'Vercel',
    badge: 'FREE',
    desc: 'High-speed global edge network with GitHub auto-deploys & custom domains',
    subdomainSuffix: '.vercel.app',
    ssl: 'Free Automatic SSL / HTTPS',
    url: 'https://vercel.com/new',
    dnsHint: 'Point @ A record to 76.76.21.21 and www CNAME to cname.vercel-dns.com',
  },
  {
    id: 'github',
    name: 'GitHub Pages',
    badge: 'FREE',
    desc: 'Reliable free static hosting directly from a public GitHub repository',
    subdomainSuffix: '.github.io',
    ssl: 'Free Enforce HTTPS Checkbox',
    url: 'https://pages.github.com/',
    dnsHint: 'Point @ A records to GitHub Pages IPs and www CNAME to username.github.io',
  },
  {
    id: 'cloudflare',
    name: 'Cloudflare Pages',
    badge: 'FREE',
    desc: 'Fast global static hosting with unlimited bandwidth and built-in DNS',
    subdomainSuffix: '.pages.dev',
    ssl: 'Free Universal SSL / HTTPS',
    url: 'https://pages.cloudflare.com/',
    dnsHint: 'Add custom domain inside Cloudflare Pages; DNS records update automatically.',
  },
  {
    id: 'freedomains',
    name: 'FreeDomains.cc',
    badge: 'FREE DOMAIN',
    desc: 'Free domain registration portal for launching custom website names with DNS management',
    subdomainSuffix: '.freedomains.cc',
    ssl: 'Pair with Free SSL (Cloudflare / Let’s Encrypt)',
    url: 'https://freedomains.cc/',
    dnsHint: 'Configure your A or CNAME DNS records inside FreeDomains.cc pointing to your web host.',
  },
  {
    id: 'googiehost',
    name: 'GoogieHost',
    badge: 'FREE HOSTING',
    desc: 'Free web hosting provider with control panel, file manager, and website upload support',
    subdomainSuffix: '.googiehost.com',
    ssl: 'Free SSL Certificate Option',
    url: 'https://googiehost.com/',
    dnsHint: 'Upload your unzipped website files in GoogieHost File Manager and update domain nameservers/DNS.',
  },
];

const HIDDEN_PROVIDERS_KEY = 'sdl_hidden_hosting_providers_v1';

function loadHiddenProviders(): string[] {
  try {
    const raw = localStorage.getItem(HIDDEN_PROVIDERS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

const PAID_REGISTRARS = [
  {
    id: 'hostinger-in',
    name: 'Hostinger India',
    badge: '₹1 Year-1 Promo',
    note: '₹1 first-year promo on .com / .in with a 3-year upfront term + 18% GST. Includes free WHOIS privacy; standard renewals apply later.',
    url: 'https://www.hostinger.in/domain-name-search',
  },
  {
    id: 'bigrock',
    name: 'BigRock India',
    badge: '₹1 Year-1 Promo',
    note: 'Frequent ₹1 or ₹99 first-year offer on 3-year .com / .in plans with UPI/INR checkout. Untick optional add-ons in cart before paying.',
    url: 'https://www.bigrock.in/domain-registration/',
  },
  {
    id: 'godaddy-in',
    name: 'GoDaddy India',
    badge: '₹1 Year-1 Promo',
    note: 'Introductory ₹1 first-year offer tied to multi-year registration. Always check Year 2+ and standard renewal pricing in your cart.',
    url: 'https://www.godaddy.com/en-in/domains',
  },
  {
    id: 'cloudflare-reg',
    name: 'Cloudflare Registrar',
    badge: 'AT-COST RENEWALS',
    note: 'Transparent at-cost renewals for .com and popular TLDs with no markup, plus free DNS & SSL.',
    url: 'https://www.cloudflare.com/products/registrar/',
  },
  {
    id: 'namecheap',
    name: 'Namecheap',
    badge: 'BEST BEGINNER',
    note: 'Beginner-friendly domain registrar with free WHOIS privacy and straightforward DNS management.',
    url: 'https://www.namecheap.com/domains/',
  },
];

const HIDDEN_PAID_KEY = 'sdl_hidden_paid_registrars_v1';

function loadHiddenPaid(): string[] {
  try {
    const raw = localStorage.getItem(HIDDEN_PAID_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

const DEPLOY_STEPS = [
  {
    step: 'STEP 01',
    title: 'Download & Unzip Your Website Package',
    body: 'Download the complete ZIP containing index.html, CSS, JavaScript, offline images, sitemap.xml, and robots.txt, then extract it into a folder.',
  },
  {
    step: 'STEP 02',
    title: 'Upload to a Free Hosting Provider',
    body: 'Open Netlify Drop (app.netlify.com/drop) or Cloudflare Pages and drag your extracted folder directly into the browser upload zone.',
  },
  {
    step: 'STEP 03',
    title: 'Test Your Free Subdomain & Automatic HTTPS',
    body: 'Within 60 seconds, your host issues a live HTTPS URL (for example, yourshop.netlify.app). Verify navigation, images, cart, and WhatsApp links on mobile.',
  },
  {
    step: 'STEP 04',
    title: 'Optionally Connect a Paid Custom Domain (.com / .in)',
    body: 'When ready for a custom domain, buy one from an accredited registrar, add the A and CNAME records from the Connect Existing Domain tab, and enable Free SSL.',
  },
];

export function DomainHostingPage({
  uid,
  projects,
  deployments,
  onReload,
  onNavigate,
  onIncrementDownload,
}: {
  uid: string;
  projects: Project[];
  deployments: DeploymentRecord[];
  onReload: () => Promise<void>;
  onNavigate?: (id: NavId) => void;
  onIncrementDownload?: () => void;
}) {
  const [selectedProjectId, setSelectedProjectId] = useState<string>(projects[0]?.id || '');
  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || projects[0] || null,
    [projects, selectedProjectId]
  );

  const [slug, setSlug] = useState<string>(() => toSlug(projects[0]?.name || 'my-business-site'));
  const [activeTab, setActiveTab] = useState<HostingTab>('free-hosting');

  // Publishing status state
  const [publishStage, setPublishStage] = useState<string>('draft');
  const [confirmedUrl, setConfirmedUrl] = useState<string>('');
  const [checklistMap, setChecklistMap] = useState<Record<string, PublishChecklist>>(() => loadChecklistMap());
  const [savingStatus, setSavingStatus] = useState(false);

  // Connect Existing Domain / DNS Check state
  const [domain, setDomain] = useState('');
  const [provider, setProvider] = useState('Netlify Drop');
  const [notes, setNotes] = useState('');
  const [checking, setChecking] = useState(false);
  const [dnsRes, setDnsRes] = useState<DnsResult | null>(null);
  const [savingDeployment, setSavingDeployment] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Backup restore ref
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [confirmDeleteProject, setConfirmDeleteProject] = useState(false);
  const [deletingProject, setDeletingProject] = useState(false);

  const [hiddenProviders, setHiddenProviders] = useState<string[]>(() => loadHiddenProviders());
  const [confirmDeleteProviderId, setConfirmDeleteProviderId] = useState<string | null>(null);
  const [hiddenPaid, setHiddenPaid] = useState<string[]>(() => loadHiddenPaid());
  const [confirmDeletePaidId, setConfirmDeletePaidId] = useState<string | null>(null);

  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(HIDDEN_PROVIDERS_KEY, JSON.stringify(hiddenProviders));
    } catch {
      // ignore storage errors
    }
  }, [hiddenProviders]);

  useEffect(() => {
    try {
      localStorage.setItem(HIDDEN_PAID_KEY, JSON.stringify(hiddenPaid));
    } catch {
      // ignore storage errors
    }
  }, [hiddenPaid]);

  const visibleProviders = useMemo(
    () => FREE_PROVIDERS.filter((p) => !hiddenProviders.includes(p.id)),
    [hiddenProviders]
  );

  const visiblePaidRegistrars = useMemo(
    () => PAID_REGISTRARS.filter((r) => !hiddenPaid.includes(r.id)),
    [hiddenPaid]
  );

  useEffect(() => {
    if (selectedProject) {
      setSlug(toSlug(selectedProject.name));
      setConfirmedUrl(selectedProject.liveUrl || '');
      setPublishStage(selectedProject.status === 'published' ? 'published' : 'draft');
    }
  }, [selectedProject?.id]);

  const checklistKey = selectedProject?.id || 'default';
  const currentChecklist: PublishChecklist = checklistMap[checklistKey] || {
    zipExported: false,
    uploadedToHost: false,
    dnsAdded: false,
    httpsVerified: false,
  };

  const toggleCheckItem = (field: keyof PublishChecklist) => {
    const nextMap = {
      ...checklistMap,
      [checklistKey]: {
        ...currentChecklist,
        [field]: !currentChecklist[field],
      },
    };
    setChecklistMap(nextMap);
    saveChecklistMap(nextMap);
  };

  const suggestedUrl = `https://${toSlug(slug)}.netlify.app`;

  const handleCopySuggested = async () => {
    try {
      await navigator.clipboard.writeText(suggestedUrl);
      setNotice({ type: 'success', message: `Copied suggested subdomain: ${suggestedUrl}` });
    } catch {
      setNotice({ type: 'info', message: `Copy manually: ${suggestedUrl}` });
    }
  };

  const handleDownloadSelectedZip = async () => {
    if (!selectedProject) {
      setNotice({
        type: 'info',
        message: 'Create or save a website project first before downloading its ZIP package.',
      });
      return;
    }
    await downloadProjectZip(selectedProject);
    onIncrementDownload?.();
    const nextMap = {
      ...checklistMap,
      [checklistKey]: { ...currentChecklist, zipExported: true },
    };
    setChecklistMap(nextMap);
    saveChecklistMap(nextMap);
    setNotice({
      type: 'success',
      message: `Downloaded ZIP package for "${selectedProject.name}". Unzip and drop it onto Netlify Drop or Cloudflare Pages.`,
    });
  };

  const handleSavePublishingStatus = async () => {
    if (!selectedProject) {
      setNotice({ type: 'error', message: 'Select a saved website project first.' });
      return;
    }
    const cleanUrl = confirmedUrl.trim();
    if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) {
      setNotice({ type: 'error', message: 'Enter a full URL starting with https:// or http://.' });
      return;
    }
    if (publishStage === 'published' && !cleanUrl) {
      setNotice({
        type: 'error',
        message: 'Enter your confirmed live HTTPS URL before marking this website as Published.',
      });
      return;
    }

    setSavingStatus(true);
    setNotice(null);
    try {
      await updateProject(selectedProject.id, {
        status: publishStage === 'published' ? 'published' : 'draft',
        liveUrl: cleanUrl.slice(0, 500),
      });
      await onReload();
      setNotice({
        type: 'success',
        message:
          publishStage === 'published'
            ? `Saved confirmed live URL (${cleanUrl}) for "${selectedProject.name}".`
            : `Updated publishing stage for "${selectedProject.name}".`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to save publishing status.',
      });
    } finally {
      setSavingStatus(false);
    }
  };

  const handleCheckDns = async () => {
    if (!domain.trim()) {
      setNotice({ type: 'error', message: 'Enter a domain name to inspect DNS records.' });
      return;
    }
    setChecking(true);
    setNotice(null);
    setDnsRes(null);
    try {
      const res = await fetch('/api/hosting/check-dns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain: domain.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setNotice({ type: 'error', message: data.error || 'DNS lookup failed.' });
        return;
      }
      setDnsRes(data);
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'DNS lookup error.' });
    } finally {
      setChecking(false);
    }
  };

  const handleSaveDeployment = async () => {
    if (!domain.trim()) {
      setNotice({ type: 'error', message: 'Domain name is required.' });
      return;
    }
    setSavingDeployment(true);
    setNotice(null);
    const status: DeploymentRecord['status'] = dnsRes?.resolved ? 'dns_verified' : 'manual_required';
    const dnsRecord = dnsRes
      ? `A: ${dnsRes.aRecords.join(', ') || 'none'} | CNAME: ${dnsRes.cnameRecords.join(', ') || 'none'}`
      : 'Not checked yet';
    try {
      await createDeployment(uid, {
        projectId: selectedProject?.id || '',
        domain: domain.trim(),
        provider,
        status,
        dnsRecord,
        notes: notes.trim(),
      });
      setNotes('');
      await onReload();
      setNotice({
        type: 'success',
        message: 'Saved deployment record. Upload your unzipped website to the host to go live.',
      });
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Failed to save record.' });
    } finally {
      setSavingDeployment(false);
    }
  };

  const handleDeleteDeployment = async (id: string, targetDomain: string) => {
    setDeletingId(id);
    setNotice(null);
    try {
      await deleteOwnedDoc('deployments', id);
      setConfirmDeleteId(null);
      await onReload();
      setNotice({ type: 'success', message: `Deleted record for ${targetDomain}.` });
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Delete failed.' });
    } finally {
      setDeletingId(null);
    }
  };

  const handleBackupJson = () => {
    if (!selectedProject) {
      setNotice({ type: 'info', message: 'Select a saved website project to export its JSON backup.' });
      return;
    }
    const backup = {
      format: 'software-developer-lakshmi-backup-v1',
      exportedAt: new Date().toISOString(),
      project: {
        name: selectedProject.name,
        businessName: selectedProject.businessName || selectedProject.name,
        category: selectedProject.category,
        description: selectedProject.description || '',
        theme: selectedProject.theme || 'Plum & Gold',
        pages: selectedProject.pages || ['Home', 'Services', 'About', 'Contact'],
        html: selectedProject.html || '',
        css: selectedProject.css || '',
        js: selectedProject.js || '',
        liveUrl: selectedProject.liveUrl || '',
        whatsapp: selectedProject.whatsapp || '',
        contactEmail: selectedProject.contactEmail || '',
        contactPhone: selectedProject.contactPhone || '',
        seoTitle: selectedProject.seoTitle || '',
        seoDescription: selectedProject.seoDescription || '',
        seoKeywords: selectedProject.seoKeywords || '',
      },
    };
    const fileName = `${toSlug(selectedProject.name)}-backup.json`;
    downloadTextFile(JSON.stringify(backup, null, 2), fileName, 'application/json');
    setNotice({ type: 'success', message: `Exported backup file ${fileName}.` });
  };

  const handleRestoreJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setRestoring(true);
    setNotice(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const src = parsed?.project || parsed;
      if (!src || typeof src.name !== 'string' || typeof src.html !== 'string') {
        setNotice({ type: 'error', message: 'Invalid backup JSON file. Choose a backup exported from this studio.' });
        return;
      }
      await createProject(uid, {
        name: src.name.slice(0, 120),
        businessName: String(src.businessName || src.name).slice(0, 120),
        category: String(src.category || 'Business').slice(0, 60),
        description: String(src.description || '').slice(0, 1200),
        theme: String(src.theme || 'Restored Backup').slice(0, 60),
        pages: Array.isArray(src.pages) ? src.pages.slice(0, 10).map(String) : ['Home', 'Contact'],
        html: String(src.html).slice(0, 195000),
        css: String(src.css || '').slice(0, 98000),
        js: String(src.js || '').slice(0, 98000),
        status: 'draft',
        liveUrl: typeof src.liveUrl === 'string' ? src.liveUrl.slice(0, 500) : '',
        whatsapp: typeof src.whatsapp === 'string' ? src.whatsapp.slice(0, 40) : '',
        contactEmail: typeof src.contactEmail === 'string' ? src.contactEmail.slice(0, 180) : '',
        contactPhone: typeof src.contactPhone === 'string' ? src.contactPhone.slice(0, 40) : '',
        seoTitle: typeof src.seoTitle === 'string' ? src.seoTitle.slice(0, 160) : '',
        seoDescription: typeof src.seoDescription === 'string' ? src.seoDescription.slice(0, 360) : '',
        seoKeywords: typeof src.seoKeywords === 'string' ? src.seoKeywords.slice(0, 300) : '',
      });
      await onReload();
      setNotice({ type: 'success', message: `Restored "${src.name}" into My Projects.` });
    } catch (err) {
      setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Unable to restore backup JSON.' });
    } finally {
      setRestoring(false);
    }
  };

  const handleResetPublishingStatus = () => {
    setPublishStage('draft');
    setConfirmedUrl('');
    const nextMap = {
      ...checklistMap,
      [checklistKey]: {
        zipExported: false,
        uploadedToHost: false,
        dnsAdded: false,
        httpsVerified: false,
      },
    };
    setChecklistMap(nextMap);
    saveChecklistMap(nextMap);
    setNotice({
      type: 'info',
      message: 'Cleared publishing URL, stage, and checklist items.',
    });
  };

  const handleDeleteSelectedProject = async () => {
    if (!selectedProject) {
      setConfirmDeleteProject(false);
      setNotice({ type: 'info', message: 'No project selected to delete.' });
      return;
    }
    setDeletingProject(true);
    setNotice(null);
    try {
      const removedName = selectedProject.name;
      await deleteOwnedDoc('projects', selectedProject.id);
      setConfirmDeleteProject(false);
      setSelectedProjectId('');
      setConfirmedUrl('');
      await onReload();
      setNotice({ type: 'success', message: `Deleted project "${removedName}".` });
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to delete project.',
      });
    } finally {
      setDeletingProject(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header matching screenshot */}
      <div className="space-y-3 pb-3 border-b border-[var(--border-subtle)]">
        <p className="text-xs font-semibold text-[var(--accent-gold)] tracking-wide">
          Free Hosting · Free Subdomains · Paid Custom Domains · DNS &amp; Free SSL Guide
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--text-primary)] leading-[1.12]">
          Free Domain &amp; Free Hosting Center
        </h1>
        <p className="text-sm text-[var(--text-secondary)] max-w-2xl leading-relaxed">
          Launch your website at zero cost using Free Hosting and Free Subdomains with HTTPS, or connect a purchased custom domain with clear DNS instructions.
        </p>
        <div className="flex flex-wrap gap-2.5 pt-1">
          <SubtleButton onClick={() => onNavigate?.('ssl')}>
            <Lock className="w-4 h-4 text-[var(--accent-gold)]" />
            SSL Certificate Manager
          </SubtleButton>
          <a
            href="https://freedomains.cc/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg border border-[var(--accent-gold)]/55 bg-[var(--bg-elevated)] text-sm font-medium text-[#fde047] hover:border-[var(--accent-gold)] whitespace-nowrap"
          >
            FreeDomains.cc
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <a
            href="https://googiehost.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg border border-[var(--accent-gold)]/55 bg-[var(--bg-elevated)] text-sm font-medium text-[#fde047] hover:border-[var(--accent-gold)] whitespace-nowrap"
          >
            GoogieHost
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <GoldButton onClick={() => void handleDownloadSelectedZip()}>
            <Download className="w-4 h-4" />
            Download Website ZIP
          </GoldButton>
        </div>
      </div>

      {notice && (
        <NoticeBanner
          type={notice.type}
          message={notice.message}
          onClose={() => setNotice(null)}
        />
      )}

      {/* Real Automatic Live URL Publishing */}
      <InstantPublishPanel projects={projects} onReload={onReload} />

      {/* Hosting Subdomain Planner Card */}
      <Panel className="space-y-4 border-[var(--accent-gold)]/45">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--accent-gold)]">
            <Radio className="w-4 h-4 shrink-0" />
            <span>Free Hosting Subdomain Planner</span>
          </div>
          <h2 className="font-serif text-2xl font-semibold text-[var(--text-primary)] leading-snug">
            Prepare &amp; Copy Your Hosting Subdomain
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
            Your suggested hosting link name is generated automatically from your project name. Download the ZIP, upload it to a free host, then paste your confirmed live HTTPS URL below.
          </p>
        </div>

        {projects.length > 0 && (
          <div>
            <FieldLabel htmlFor="host-proj">Select Website Project</FieldLabel>
            <select
              id="host-proj"
              className={inputCls}
              value={selectedProject?.id || ''}
              onChange={(e) => setSelectedProjectId(e.target.value)}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="space-y-2">
          <FieldLabel htmlFor="host-slug">Website Link Name (Suggested Subdomain Slug)</FieldLabel>
          <input
            id="host-slug"
            className={`${inputCls} font-mono`}
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="deccan-royal-menswear"
          />
          <div className="flex flex-col sm:flex-row gap-2.5">
            <GoldButton
              onClick={() => void handleDownloadSelectedZip()}
              className="flex-1 min-h-[44px]"
            >
              <Globe className="w-4 h-4" />
              Download ZIP to Deploy Live
            </GoldButton>
            <button
              type="button"
              onClick={() => {
                setSlug('');
                setNotice({ type: 'info', message: 'Cleared subdomain slug.' });
              }}
              className="inline-flex items-center justify-center gap-2 px-5 min-h-[44px] rounded-lg border border-rose-500/50 bg-rose-950/40 text-sm font-semibold text-rose-200 hover:bg-rose-900/55 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
          </div>
        </div>

        <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-4 space-y-2.5">
          <p className="text-xs text-[var(--text-secondary)]">
            Suggested Free Subdomain Preview (activates once uploaded to your chosen host):
          </p>
          <p className="font-mono text-xs sm:text-sm text-[var(--accent-gold)] break-all">
            {suggestedUrl}
          </p>
          <SubtleButton
            onClick={() => void handleCopySuggested()}
            className="text-xs min-h-[36px] px-3 py-1.5"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy Link
          </SubtleButton>
        </div>
      </Panel>

      {/* Important Notice About .com Domains */}
      <div className="rounded-2xl border border-[var(--accent-gold)]/45 bg-[var(--bg-surface)] p-5 flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-[var(--accent-gold)] shrink-0 mt-0.5" />
        <div className="space-y-2 text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
          <p>
            <strong className="text-[var(--text-primary)]">Important Notice About .com Domains:</strong>{' '}
            A .com (or .in) custom domain is NOT free — it normally requires paid registration and annual renewal at an accredited registrar. However, static web hosting, subdomains (like .netlify.app or .pages.dev), and SSL/HTTPS certificates are genuinely FREE.
          </p>
          <p>
            This studio never claims a domain is purchased or connected automatically. Update your Publishing Status below only after you complete your upload or DNS setup.
          </p>
        </div>
      </div>

      {/* Website Publishing Status */}
      <Panel className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-[var(--text-primary)] leading-snug">
            Website Publishing Status{' '}
            <span className="text-[var(--accent-gold)]">
              · {selectedProject ? selectedProject.name : 'No project selected'}
            </span>
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Track your real deployment progress manually. Status updates only when you confirm each step.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <SubtleButton
            onClick={() => void handleSavePublishingStatus()}
            disabled={savingStatus || !selectedProject}
            className="text-xs"
          >
            {savingStatus ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            Save Publishing Status
          </SubtleButton>
          <button
            type="button"
            onClick={handleResetPublishingStatus}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[40px] rounded-lg border border-rose-500/50 bg-rose-950/40 text-xs font-semibold text-rose-200 hover:bg-rose-900/55 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete
          </button>
        </div>

        <div>
          <FieldLabel htmlFor="pub-stage">Current Publishing Stage (Owner Confirmed)</FieldLabel>
          <select
            id="pub-stage"
            className={inputCls}
            value={publishStage}
            onChange={(e) => setPublishStage(e.target.value)}
          >
            <option value="draft">Not Published Yet (Draft / Local)</option>
            <option value="zip_ready">ZIP Exported — Ready to Upload</option>
            <option value="uploaded">Uploaded to Hosting Account</option>
            <option value="published">Live &amp; HTTPS Verified (Published)</option>
          </select>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label htmlFor="pub-url" className="text-xs font-medium text-[var(--text-secondary)]">
              Confirmed Live Website URL (Auto or Custom)
            </label>
            <button
              type="button"
              onClick={() => setConfirmedUrl(suggestedUrl)}
              className="text-xs font-semibold text-[var(--accent-gold)] hover:underline cursor-pointer whitespace-nowrap"
            >
              Use Suggested URL
            </button>
          </div>
          <input
            id="pub-url"
            type="url"
            className={inputCls}
            value={confirmedUrl}
            onChange={(e) => setConfirmedUrl(e.target.value)}
            placeholder="https://your-site.netlify.app"
          />
        </div>

        <div className="space-y-2">
          {[
            { key: 'zipExported' as const, label: 'Website ZIP exported' },
            { key: 'uploadedToHost' as const, label: 'Uploaded to hosting account' },
            { key: 'dnsAdded' as const, label: 'DNS records added (if custom)' },
            { key: 'httpsVerified' as const, label: 'HTTPS padlock verified live' },
          ].map((item) => (
            <label
              key={item.key}
              className="flex items-center gap-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-3.5 py-3 text-xs sm:text-sm text-[var(--text-primary)] cursor-pointer hover:border-[var(--accent-gold)]/45 transition-colors"
            >
              <input
                type="checkbox"
                checked={currentChecklist[item.key]}
                onChange={() => toggleCheckItem(item.key)}
                className="w-4 h-4 accent-[#eab308] rounded shrink-0"
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>
      </Panel>

      {/* 4-Tab Selector Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { id: 'free-hosting' as HostingTab, badge: 'FREE', title: 'Free Hosting' },
          { id: 'free-subdomains' as HostingTab, badge: 'FREE', title: 'Free Subdomains & Domains' },
          { id: 'paid-domains' as HostingTab, badge: 'PAID', title: 'Paid Custom Domains' },
          { id: 'connect-dns' as HostingTab, badge: 'DNS & SSL', title: 'Connect Existing Domain' },
        ].map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`text-left rounded-xl border p-4 transition-colors cursor-pointer space-y-1 ${
                active
                  ? 'bg-[var(--bg-elevated)] border-[var(--accent-gold)]'
                  : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:border-[var(--accent-gold)]/50'
              }`}
            >
              <span
                className={`block text-[10px] font-bold uppercase tracking-wider ${
                  tab.badge === 'FREE' ? 'text-emerald-300' : 'text-[var(--accent-gold)]'
                }`}
              >
                {tab.badge}
              </span>
              <span className="block text-sm font-semibold text-[var(--text-primary)] leading-snug">
                {tab.title}
              </span>
            </button>
          );
        })}
      </div>

      {/* Active Tab Content */}
      {activeTab === 'free-hosting' && (
        <div className="space-y-4">
          {hiddenProviders.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs text-[var(--text-secondary)]">
              <span>{hiddenProviders.length} provider{hiddenProviders.length > 1 ? 's' : ''} removed from this list.</span>
              <SubtleButton
                onClick={() => {
                  setHiddenProviders([]);
                  setNotice({ type: 'info', message: 'Restored all free domain and hosting providers.' });
                }}
                className="!min-h-[32px] !px-3 !py-1 !text-xs"
              >
                Restore Hidden ({hiddenProviders.length})
              </SubtleButton>
            </div>
          )}
          <div className="grid md:grid-cols-2 gap-4">
            {visibleProviders.map((p) => {
              const exampleSub =
                p.id === 'github'
                  ? `username.github.io/${toSlug(slug)}`
                  : `${toSlug(slug)}${p.subdomainSuffix}`;
              const isConfirmingDel = confirmDeleteProviderId === p.id;
              return (
                <Panel key={p.id} className="flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
                        <Server className="w-4 h-4 text-[var(--accent-gold)] shrink-0" />
                        <span>{p.name}</span>
                      </div>
                      <span className="text-[11px] font-bold text-emerald-300">{p.badge}</span>
                    </div>
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                      {p.desc}
                    </p>
                    <div className="space-y-1 text-xs pt-1">
                      <div className="text-[var(--text-muted)]">
                        Domain / Subdomain:{' '}
                        <span className="font-mono text-[var(--text-primary)] break-all">
                          {exampleSub}
                        </span>
                      </div>
                      <div className="text-[var(--text-muted)]">
                        SSL / HTTPS:{' '}
                        <span className="text-emerald-300">{p.ssl}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={p.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-lg bg-[var(--accent-gold)] text-[var(--accent-gold-text)] font-semibold text-sm hover:bg-[var(--accent-gold-hover)] whitespace-nowrap"
                    >
                      Open Provider
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <SubtleButton
                      onClick={() => {
                        setProvider(p.name);
                        setNotes(p.dnsHint);
                        setActiveTab('connect-dns');
                      }}
                    >
                      DNS Guide
                    </SubtleButton>
                    {isConfirmingDel ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setHiddenProviders((prev) => [...prev, p.id]);
                            setConfirmDeleteProviderId(null);
                            setNotice({ type: 'info', message: `Removed ${p.name} from list. Use Restore Hidden anytime.` });
                          }}
                          className="inline-flex items-center gap-1 px-3 py-2 min-h-[40px] rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Accept Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteProviderId(null)}
                          className="inline-flex items-center px-2.5 py-2 min-h-[40px] rounded-lg border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] hover:text-white cursor-pointer whitespace-nowrap"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteProviderId(p.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border border-rose-500/45 bg-rose-950/35 text-xs font-medium text-rose-200 hover:bg-rose-900/55 cursor-pointer whitespace-nowrap shrink-0"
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
          {visibleProviders.length === 0 && (
            <Panel className="text-center py-8 space-y-3">
              <p className="text-sm text-[var(--text-secondary)]">All free hosting providers are hidden.</p>
              <GoldButton onClick={() => setHiddenProviders([])}>Restore All Providers</GoldButton>
            </Panel>
          )}
        </div>
      )}

      {activeTab === 'free-subdomains' && (
        <Panel className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Free Domain &amp; Subdomain Options for &ldquo;{toSlug(slug)}&rdquo;
            </h2>
            {hiddenProviders.length > 0 && (
              <SubtleButton
                onClick={() => setHiddenProviders([])}
                className="!min-h-[32px] !px-3 !py-1 !text-xs"
              >
                Restore Hidden ({hiddenProviders.length})
              </SubtleButton>
            )}
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            {visibleProviders.map((p) => {
              const host =
                p.id === 'github'
                  ? `https://username.github.io/${toSlug(slug)}`
                  : `https://${toSlug(slug)}${p.subdomainSuffix}`;
              const isConfirmingDel = confirmDeleteProviderId === `sub-${p.id}`;
              return (
                <div
                  key={p.id}
                  className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--text-primary)]">
                        {p.name} <span className="text-emerald-300 font-normal">· {p.badge}</span>
                      </div>
                      <div className="font-mono text-xs text-[var(--accent-gold)] truncate">{host}</div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(host);
                          setNotice({ type: 'success', message: `Copied ${host}` });
                        } catch {
                          setNotice({ type: 'info', message: host });
                        }
                      }}
                      className="p-2 rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--accent-gold)] cursor-pointer shrink-0"
                      aria-label={`Copy ${host}`}
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={p.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--accent-gold)] text-[var(--accent-gold-text)] text-xs font-semibold hover:bg-[var(--accent-gold-hover)]"
                    >
                      Open
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    {isConfirmingDel ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setHiddenProviders((prev) => [...prev, p.id]);
                            setConfirmDeleteProviderId(null);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                          Accept Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteProviderId(null)}
                          className="px-2 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteProviderId(`sub-${p.id}`)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-500/45 bg-rose-950/35 text-xs font-medium text-rose-200 hover:bg-rose-900/55 cursor-pointer"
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
        </Panel>
      )}

      {activeTab === 'paid-domains' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-500/45 bg-amber-950/30 p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[#fde047] shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs sm:text-sm text-amber-100/90 leading-relaxed">
              <p>
                <strong className="text-[#fde047]">Honest Guide to ₹1 Domain Offers (India):</strong>{' '}
                Registrars like <strong>Hostinger India</strong>, <strong>BigRock</strong>, and <strong>GoDaddy India</strong> offer real <strong>₹1 first-year promos</strong> on <code>.com</code> / <code>.in</code> domains — usually requiring a <strong>3-year upfront term</strong> plus 18% GST (standard rates apply to Years 2 &amp; 3 and renewals). Untick optional cart add-ons before paying.
              </p>
              <p className="text-xs text-amber-200/80">
                For flat, predictable renewals with no multi-year lock-in, compare <strong>Cloudflare Registrar</strong> or <strong>Namecheap</strong>.
              </p>
            </div>
          </div>

          {hiddenPaid.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs text-[var(--text-secondary)]">
              <span>{hiddenPaid.length} registrar{hiddenPaid.length > 1 ? 's' : ''} removed from this list.</span>
              <SubtleButton
                onClick={() => {
                  setHiddenPaid([]);
                  setNotice({ type: 'info', message: 'Restored all paid custom domain registrars.' });
                }}
                className="!min-h-[32px] !px-3 !py-1 !text-xs"
              >
                Restore Hidden ({hiddenPaid.length})
              </SubtleButton>
            </div>
          )}

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {visiblePaidRegistrars.map((reg) => {
              const isConfirming = confirmDeletePaidId === reg.id;
              return (
                <Panel key={reg.id} className="flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-semibold text-[var(--text-primary)]">{reg.name}</h3>
                      <span
                        className={`text-[11px] font-bold shrink-0 ${
                          reg.badge.includes('₹1') ? 'text-[#fde047]' : 'text-emerald-300'
                        }`}
                      >
                        {reg.badge}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{reg.note}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={reg.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-lg bg-[var(--accent-gold)] text-[var(--accent-gold-text)] font-semibold text-sm hover:bg-[var(--accent-gold-hover)] whitespace-nowrap"
                    >
                      Check Offer <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    {isConfirming ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setHiddenPaid((prev) => [...prev, reg.id]);
                            setConfirmDeletePaidId(null);
                            setNotice({ type: 'info', message: `Removed ${reg.name}. Use Restore Hidden anytime.` });
                          }}
                          className="inline-flex items-center gap-1 px-3 py-2 min-h-[40px] rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Accept Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeletePaidId(null)}
                          className="inline-flex items-center px-2.5 py-2 min-h-[40px] rounded-lg border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] hover:text-white cursor-pointer whitespace-nowrap"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeletePaidId(reg.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border border-rose-500/45 bg-rose-950/35 text-xs font-medium text-rose-200 hover:bg-rose-900/55 cursor-pointer whitespace-nowrap shrink-0"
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
          {visiblePaidRegistrars.length === 0 && (
            <Panel className="text-center py-8 space-y-3">
              <p className="text-sm text-[var(--text-secondary)]">All paid domain registrars are hidden.</p>
              <GoldButton onClick={() => setHiddenPaid([])}>Restore All Registrars</GoldButton>
            </Panel>
          )}
        </div>
      )}

      {activeTab === 'connect-dns' && (
        <div className="grid xl:grid-cols-12 gap-5">
          <Panel className="xl:col-span-6 space-y-4">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Connect &amp; Verify Existing Domain DNS
            </h2>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                className={inputCls}
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                placeholder="yourdomain.com"
              />
              <GoldButton onClick={() => void handleCheckDns()} disabled={checking}>
                {checking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                Check DNS
              </GoldButton>
            </div>

            {dnsRes && (
              <div className="rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-4 space-y-1.5 text-xs">
                <div className="font-semibold text-[var(--text-primary)]">
                  {dnsRes.domain}: {dnsRes.resolved ? 'DNS Records Found' : 'No A or CNAME records detected'}
                </div>
                <div className="font-mono text-[var(--text-secondary)]">A: {dnsRes.aRecords.join(', ') || '—'}</div>
                <div className="font-mono text-[var(--text-secondary)]">CNAME: {dnsRes.cnameRecords.join(', ') || '—'}</div>
                <div className="font-mono text-[var(--text-secondary)] break-all">
                  TXT: {dnsRes.txtRecords.slice(0, 3).join(' | ') || '—'}
                </div>
              </div>
            )}

            <div>
              <FieldLabel>Hosting Provider</FieldLabel>
              <select
                className={inputCls}
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
              >
                <option>Netlify Drop</option>
                <option>Vercel</option>
                <option>Cloudflare Pages</option>
                <option>GitHub Pages</option>
                <option>FreeDomains.cc</option>
                <option>GoogieHost</option>
                <option>Firebase Hosting</option>
                <option>Custom VPS / Nginx</option>
              </select>
            </div>

            <div>
              <FieldLabel>DNS Notes</FieldLabel>
              <textarea
                rows={2}
                className={inputCls}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="A / CNAME targets, nameservers, or setup status..."
              />
            </div>

            <GoldButton onClick={() => void handleSaveDeployment()} disabled={savingDeployment}>
              {savingDeployment ? <Loader2 className="w-4 h-4 animate-spin" /> : <Server className="w-4 h-4" />}
              Save Deployment Record
            </GoldButton>
          </Panel>

          <Panel className="xl:col-span-6 space-y-3">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Saved Domain Records ({deployments.length})
            </h2>
            {deployments.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No domain records saved yet.</p>
            ) : (
              <div className="space-y-2 max-h-[320px] overflow-y-auto">
                {deployments.map((d) => {
                  const isConfirming = confirmDeleteId === d.id;
                  const isBusy = deletingId === d.id;
                  return (
                    <div
                      key={d.id}
                      className="rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3 text-xs space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-[var(--text-primary)]">
                            {d.domain} · {d.provider}
                          </div>
                          <div className="text-[var(--text-muted)] break-all">
                            {d.status.replace('_', ' ')} · {d.dnsRecord}
                          </div>
                        </div>
                        {!isConfirming && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(d.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-rose-500/45 bg-rose-950/35 text-[11px] font-medium text-rose-200 hover:bg-rose-900/50 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3 h-3" />
                            Delete
                          </button>
                        )}
                      </div>
                      {isConfirming && (
                        <div className="flex items-center justify-end gap-2 pt-1 border-t border-[var(--border-subtle)]">
                          <span className="text-rose-200 mr-auto">Delete {d.domain}?</span>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeleteDeployment(d.id, d.domain)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-600 text-white text-[11px] font-semibold hover:bg-rose-500 cursor-pointer"
                          >
                            {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                            Accept Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded-md border border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* Step-by-step Hosting Deployment Guide */}
      <Panel className="space-y-4">
        <h2 className="text-xl font-semibold text-[var(--text-primary)] leading-snug">
          Step-by-step Hosting Deployment Guide
        </h2>
        <div className="grid md:grid-cols-2 gap-3.5">
          {DEPLOY_STEPS.map((item) => (
            <div
              key={item.step}
              className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-4 space-y-2"
            >
              <span className="block text-[11px] font-bold tracking-wider text-[var(--accent-gold)]">
                {item.step}
              </span>
              <h3 className="text-base font-semibold text-[var(--text-primary)] leading-snug">
                {item.title}
              </h3>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </Panel>

      {/* Website Backup & Restoration */}
      <Panel className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">
            Website Backup &amp; Restoration
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Export your entire project configuration as a portable JSON backup or restore an earlier snapshot anytime.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <GoldButton onClick={handleBackupJson}>
            <Download className="w-4 h-4" />
            Backup Project JSON
          </GoldButton>
          <input
            ref={restoreInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => void handleRestoreJson(e)}
          />
          <SubtleButton
            onClick={() => restoreInputRef.current?.click()}
            disabled={restoring}
          >
            {restoring ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            Restore Backup JSON
          </SubtleButton>
          {confirmDeleteProject ? (
            <>
              <button
                type="button"
                disabled={deletingProject}
                onClick={() => void handleDeleteSelectedProject()}
                className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-lg bg-rose-600 text-white text-sm font-semibold hover:bg-rose-500 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {deletingProject ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                Accept Delete
              </button>
              <SubtleButton onClick={() => setConfirmDeleteProject(false)} disabled={deletingProject}>
                Cancel
              </SubtleButton>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (!selectedProject) {
                  setNotice({ type: 'info', message: 'No project selected to delete.' });
                } else {
                  setConfirmDeleteProject(true);
                }
              }}
              className="inline-flex items-center justify-center gap-2 px-4 min-h-[40px] rounded-lg border border-rose-500/50 bg-rose-950/40 text-sm font-semibold text-rose-200 hover:bg-rose-900/55 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
          )}
        </div>
      </Panel>
    </div>
  );
}
