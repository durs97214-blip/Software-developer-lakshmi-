import React, { useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  UploadCloud,
  FolderOpen,
  Upload,
  Plus,
  Trash2,
  Wand2,
  Sparkles,
  Download,
  Save,
  Monitor,
  Smartphone,
  FileCode2,
  FileImage,
  X,
  Loader2,
  Edit3,
  Check,
} from 'lucide-react';
import {
  PageHeader,
  Panel,
  GoldButton,
  SubtleButton,
  FieldLabel,
  NoticeBanner,
  inputCls,
} from '../components/ui';
import { GENERATED_IMAGES } from '../lib/templates';
import {
  buildSrcDocPreview,
  generateRobotsTxt,
  generateSitemapXml,
  triggerDownload,
} from '../lib/zipExport';
import { createProject } from '../lib/firestoreService';
import type { Language, Project, ServerHealth } from '../types';

const BUSINESS_CATEGORIES = [
  "Men's Fashion Shop",
  'Silk & Sarees',
  'Restaurant & Cafe',
  'Electronics & Gadgets',
  'Jewellery Store',
  'Real Estate',
  'Healthcare Clinic',
  'Education & Coaching',
  'Software & IT',
  'Beauty & Salon',
  'Agency',
  'Other',
];

const CONTENT_LANGUAGES = [
  { value: 'English', label: 'English', apiLang: 'en' as Language },
  { value: 'Telugu (తెలుగు)', label: 'Telugu (తెలుగు)', apiLang: 'te' as Language },
  { value: 'Bilingual (English + తెలుగు)', label: 'Bilingual (English + తెలుగు)', apiLang: 'te' as Language },
];

const HERO_PRESETS = [
  { id: 'fashion', label: "Men's Fashion Studio", src: GENERATED_IMAGES.fashion },
  { id: 'dining', label: 'Fine Dining Interior', src: GENERATED_IMAGES.restaurant },
  { id: 'bottle', label: 'Obsidian Water Bottle', src: GENERATED_IMAGES.heroPlatform },
  { id: 'villa', label: 'Luxury Twilight Villa', src: GENERATED_IMAGES.agency },
  { id: 'watch', label: 'Gold Chronograph Watch', src: GENERATED_IMAGES.watch },
];

interface ProductDraft {
  id: string;
  name: string;
  price: string;
  description: string;
}

interface UploadedFileItem {
  id: string;
  name: string;
  path: string;
  kind: 'html' | 'css' | 'js' | 'image';
  size: number;
  text?: string;
  dataUrl?: string;
  blob?: Blob;
}

interface GeneratedBundle {
  html: string;
  css: string;
  js: string;
  source: 'auto' | 'ai' | 'upload';
  title: string;
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeExternalUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

function getInitials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'SL';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function extractBodyContent(rawHtml: string): string {
  const match = rawHtml.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  return match ? match[1].trim() : rawHtml.trim();
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsText(file);
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function imageMimeFromName(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.ico')) return 'image/x-icon';
  return 'application/octet-stream';
}

function isImagePath(name: string): boolean {
  return /\.(png|jpe?g|webp|gif|svg|ico)$/i.test(name);
}

function inlineUploadedImages(html: string, files: UploadedFileItem[]): string {
  const imageFiles = files.filter((f) => f.kind === 'image' && f.dataUrl);
  if (imageFiles.length === 0) return html;
  let output = html;
  for (const img of imageFiles) {
    const escapedPath = img.path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const escapedBase = img.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const reFull = new RegExp(`(src|href)=["'](?:\\./)?${escapedPath}["']`, 'gi');
    const reBase = new RegExp(`(src|href)=["'](?:\\./)?(?:[^"']*/)?${escapedBase}["']`, 'gi');
    output = output.replace(reFull, `$1="${img.dataUrl}"`).replace(reBase, `$1="${img.dataUrl}"`);
  }
  return output;
}

function buildGeneratedBusinessSite(opts: {
  businessName: string;
  category: string;
  description: string;
  contentLanguage: string;
  include3DShowcase: boolean;
  phone: string;
  whatsapp: string;
  email: string;
  openingHours: string;
  address: string;
  logoDataUrl: string | null;
  heroImageUrl: string;
  products: ProductDraft[];
  instagramUrl: string;
  facebookUrl: string;
  youtubeUrl: string;
  linkedinUrl: string;
}): GeneratedBundle {
  const rawName = opts.businessName.trim() || 'Sri Lakshmi Business';
  const safeName = escapeHtml(rawName);
  const safeCategory = escapeHtml(opts.category);
  const safeDesc = escapeHtml(
    opts.description.trim() ||
      `Welcome to ${rawName} — delivering quality ${opts.category.toLowerCase()} products and services with fast customer support.`
  );
  const initials = escapeHtml(getInitials(rawName));
  const waDigits = opts.whatsapp.replace(/[^0-9]/g, '');
  const waHref = waDigits
    ? `https://wa.me/${waDigits}?text=${encodeURIComponent(`Hello ${rawName}, I would like to inquire about your products and services.`)}`
    : '#contact';

  const isTelugu = opts.contentLanguage === 'Telugu (తెలుగు)';
  const isBilingual = opts.contentLanguage.startsWith('Bilingual');

  const navOfferings = isTelugu ? 'ఉత్పత్తులు' : isBilingual ? 'Offerings / ఉత్పత్తులు' : 'Products';
  const navAbout = isTelugu ? 'గురించి' : isBilingual ? 'About / గురించి' : 'About';
  const navContact = isTelugu ? 'సంప్రదించండి' : isBilingual ? 'Contact / సంప్రదించండి' : 'Contact';
  const heroCta = isTelugu ? 'వాట్సాప్‌లో ఆర్డర్ చేయండి' : isBilingual ? 'Order on WhatsApp / ఆర్డర్' : 'Order on WhatsApp';
  const viewCatalogCta = isTelugu ? 'ఉత్పత్తులు చూడండి' : 'Explore Products';
  const sectionProductsTitle = isTelugu
    ? 'మా ఉత్పత్తులు & సేవలు'
    : isBilingual
      ? 'Products & Services · ఉత్పత్తులు & సేవలు'
      : 'Products, Prices & Services';
  const sectionContactTitle = isTelugu
    ? 'సంప్రదించండి & సమయాలు'
    : isBilingual
      ? 'Visit & Contact Us · సంప్రదించండి'
      : 'Contact, Location & Hours';

  const logoMarkup = opts.logoDataUrl
    ? `<img src="${opts.logoDataUrl}" alt="${safeName}" class="brand-logo" />`
    : `<span class="brand-monogram">${initials}</span>`;

  const validProducts = opts.products.filter((p) => p.name.trim() || p.price.trim() || p.description.trim());
  const displayProducts =
    validProducts.length > 0
      ? validProducts
      : [
          {
            id: 'default-1',
            name: `${rawName} Signature Offering`,
            price: '₹1,999',
            description: `Premium ${opts.category.toLowerCase()} selection tailored for local and online customers.`,
          },
          {
            id: 'default-2',
            name: 'Express Customer Order',
            price: '₹999',
            description: 'Quick booking and doorstep confirmation directly through WhatsApp.',
          },
        ];

  const productCardsHtml = displayProducts
    .map((p, idx) => {
      const pName = escapeHtml(p.name.trim() || `Product #${idx + 1}`);
      const pPrice = escapeHtml(p.price.trim() || 'Price on Request');
      const pDesc = escapeHtml(
        p.description.trim() || `Quality ${opts.category.toLowerCase()} item available for direct order.`
      );
      const itemWa = waDigits
        ? `https://wa.me/${waDigits}?text=${encodeURIComponent(
            `Hello ${rawName}, I want to order: ${p.name.trim() || `Product #${idx + 1}`} (${p.price.trim() || 'quote'}).`
          )}`
        : '#contact';
      return `<article class="product-card${opts.include3DShowcase ? ' tilt-3d' : ''}">
        <div class="product-index">0${idx + 1}</div>
        <h3>${pName}</h3>
        <p>${pDesc}</p>
        <div class="product-footer">
          <span class="price">${pPrice}</span>
          <a href="${itemWa}" target="_blank" rel="noopener noreferrer" class="btn btn-sm">Order</a>
        </div>
      </article>`;
    })
    .join('\n      ');

  const safePhone = escapeHtml(opts.phone.trim());
  const safeEmail = escapeHtml(opts.email.trim());
  const safeHours = escapeHtml(opts.openingHours.trim());
  const safeAddress = escapeHtml(opts.address.trim());
  const telHref = opts.phone.trim() ? `tel:${opts.phone.replace(/[^0-9+]/g, '')}` : '';
  const mailHref = opts.email.trim() ? `mailto:${encodeURIComponent(opts.email.trim())}` : '';

  const socials = [
    { label: 'Instagram', url: safeExternalUrl(opts.instagramUrl) },
    { label: 'Facebook', url: safeExternalUrl(opts.facebookUrl) },
    { label: 'YouTube', url: safeExternalUrl(opts.youtubeUrl) },
    { label: 'LinkedIn', url: safeExternalUrl(opts.linkedinUrl) },
  ].filter((s) => Boolean(s.url));

  const socialHtml =
    socials.length > 0
      ? `<div class="social-row">
          ${socials
            .map(
              (s) =>
                `<a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer" class="social-link">${s.label}</a>`
            )
            .join('\n          ')}
        </div>`
      : '';

  const html = `<header class="site-header">
  <a href="#top" class="brand">
    ${logoMarkup}
    <span class="brand-name">${safeName}</span>
  </a>
  <nav class="site-nav">
    <a href="#about">${navAbout}</a>
    <a href="#products">${navOfferings}</a>
    <a href="#contact">${navContact}</a>
  </nav>
  <a href="${waHref}" target="_blank" rel="noopener noreferrer" class="btn">${heroCta}</a>
</header>

<main id="top">
  <section class="hero" id="about">
    <div class="hero-copy">
      <div class="eyebrow">${safeCategory}</div>
      <h1>${safeName}</h1>
      <p>${safeDesc}</p>
      <div class="hero-actions">
        <a href="${waHref}" target="_blank" rel="noopener noreferrer" class="btn">${heroCta}</a>
        <a href="#products" class="btn btn-outline">${viewCatalogCta}</a>
      </div>
    </div>
    <div class="hero-media${opts.include3DShowcase ? ' tilt-3d' : ''}">
      <img src="${opts.heroImageUrl}" alt="${safeName}" />
    </div>
  </section>

  <section class="section" id="products">
    <div class="section-head">
      <h2>${sectionProductsTitle}</h2>
      <p class="section-sub">Browse offerings from ${safeName} and confirm directly over WhatsApp.${
        opts.include3DShowcase ? ' Interactive 3D perspective enabled.' : ''
      }</p>
    </div>
    <div class="product-grid${opts.include3DShowcase ? ' stage-3d' : ''}">
      ${productCardsHtml}
    </div>
  </section>

  <section class="section" id="contact">
    <div class="section-head">
      <h2>${sectionContactTitle}</h2>
      <p class="section-sub">Reach us directly by phone, email, WhatsApp, or visit our location.</p>
    </div>
    <div class="contact-grid">
      <div class="info-card">
        <h3>Business Details</h3>
        <ul class="info-list">
          ${safePhone ? `<li><span>Phone</span>${telHref ? `<a href="${telHref}">${safePhone}</a>` : safePhone}</li>` : ''}
          ${waDigits ? `<li><span>WhatsApp</span><a href="${waHref}" target="_blank" rel="noopener noreferrer">+${waDigits}</a></li>` : ''}
          ${safeEmail ? `<li><span>Email</span>${mailHref ? `<a href="${mailHref}">${safeEmail}</a>` : safeEmail}</li>` : ''}
          ${safeHours ? `<li><span>Hours</span><strong>${safeHours}</strong></li>` : ''}
          ${safeAddress ? `<li><span>Address</span><strong>${safeAddress}</strong></li>` : ''}
        </ul>
        ${socialHtml}
      </div>
      <form id="contactForm" class="info-card contact-form">
        <h3>Send an Inquiry</h3>
        <input name="name" placeholder="Your Name" required />
        <input name="phone" placeholder="Phone or WhatsApp Number" required />
        <textarea name="message" rows="4" placeholder="Tell us what you are looking for..." required></textarea>
        <button type="submit" class="btn">Send Message</button>
        <div id="formMessage" class="form-msg"></div>
      </form>
    </div>
  </section>
</main>

<footer class="site-footer">
  <span>© ${new Date().getFullYear()} ${safeName}</span>
  <span>Built with Software Developer Lakshmi</span>
</footer>`;

  const css = `:root {
  --bg: #0c0716;
  --surface: #180f2b;
  --elevated: #23163d;
  --border: rgba(234, 179, 8, 0.2);
  --text: #f8f5fc;
  --muted: #b8add1;
  --gold: #eab308;
  --gold-hover: #facc15;
}
* { box-sizing: border-box; margin: 0; padding: 0; }
html { scroll-behavior: smooth; }
body { font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; background: var(--bg); color: var(--text); line-height: 1.6; }
a { color: inherit; text-decoration: none; }
.site-header { position: sticky; top: 0; z-index: 20; display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 14px 6%; background: rgba(12, 7, 22, 0.92); backdrop-filter: blur(10px); border-bottom: 1px solid rgba(255,255,255,0.08); }
.brand { display: inline-flex; align-items: center; gap: 10px; min-width: 0; }
.brand-logo { width: 38px; height: 38px; object-fit: cover; border-radius: 10px; border: 1px solid var(--border); }
.brand-monogram { width: 38px; height: 38px; border-radius: 10px; display: inline-flex; align-items: center; justify-content: center; background: var(--elevated); border: 1px solid var(--border); color: var(--gold); font-weight: 800; font-size: 0.92rem; }
.brand-name { font-weight: 700; font-size: 1.05rem; letter-spacing: -0.01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 240px; }
.site-nav { display: flex; gap: 24px; color: var(--muted); font-size: 0.92rem; }
.site-nav a:hover { color: var(--gold); }
.btn { display: inline-flex; align-items: center; justify-content: center; padding: 11px 20px; border-radius: 10px; background: var(--gold); color: #0c0716; font-weight: 700; font-size: 0.9rem; border: none; cursor: pointer; transition: transform 0.2s, background 0.2s; white-space: nowrap; }
.btn:hover { background: var(--gold-hover); transform: translateY(-1px); }
.btn-outline { background: transparent; color: var(--text); border: 1px solid rgba(255,255,255,0.24); }
.btn-outline:hover { background: rgba(255,255,255,0.06); color: var(--gold); border-color: var(--gold); }
.btn-sm { padding: 8px 14px; font-size: 0.82rem; border-radius: 8px; }
.hero { max-width: 1200px; margin: 0 auto; padding: 56px 6%; display: grid; grid-template-columns: 1.08fr 0.92fr; gap: 36px; align-items: center; }
.eyebrow { color: var(--gold); font-size: 0.82rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; margin-bottom: 12px; }
.hero h1 { font-size: clamp(2rem, 4.4vw, 3.3rem); line-height: 1.1; margin-bottom: 16px; }
.hero p { color: var(--muted); font-size: 1.02rem; max-width: 56ch; margin-bottom: 24px; }
.hero-actions { display: flex; flex-wrap: wrap; gap: 12px; }
.hero-media { width: 100%; aspect-ratio: 4 / 3; border-radius: 18px; overflow: hidden; border: 1px solid var(--border); background: var(--surface); box-shadow: 0 24px 60px rgba(0,0,0,0.45); }
.hero-media img { width: 100%; height: 100%; object-fit: cover; display: block; }
.section { max-width: 1200px; margin: 0 auto; padding: 56px 6%; border-top: 1px solid rgba(255,255,255,0.08); }
.section-head { margin-bottom: 28px; }
.section h2 { font-size: clamp(1.5rem, 3vw, 2.1rem); margin-bottom: 8px; }
.section-sub { color: var(--muted); max-width: 60ch; font-size: 0.95rem; }
.product-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 20px; }
.stage-3d { perspective: 1100px; }
.product-card { background: var(--surface); border: 1px solid rgba(255,255,255,0.09); border-radius: 16px; padding: 22px; display: flex; flex-direction: column; gap: 12px; transition: transform 0.25s ease, border-color 0.25s ease, box-shadow 0.25s ease; }
.product-card:hover { border-color: var(--gold); box-shadow: 0 18px 36px rgba(0,0,0,0.42); }
.tilt-3d { transform-style: preserve-3d; will-change: transform; }
.product-index { color: var(--gold); font-size: 0.78rem; font-weight: 700; letter-spacing: 0.08em; }
.product-card h3 { font-size: 1.12rem; }
.product-card p { color: var(--muted); font-size: 0.9rem; flex: 1; }
.product-footer { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-top: 12px; border-top: 1px solid rgba(255,255,255,0.08); }
.price { color: var(--gold); font-size: 1.18rem; font-weight: 800; }
.contact-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 22px; }
.info-card { background: var(--surface); border: 1px solid rgba(255,255,255,0.09); border-radius: 16px; padding: 24px; }
.info-card h3 { font-size: 1.1rem; margin-bottom: 16px; color: var(--gold); }
.info-list { list-style: none; display: grid; gap: 12px; }
.info-list li { display: grid; gap: 3px; padding-bottom: 10px; border-bottom: 1px solid rgba(255,255,255,0.06); font-size: 0.92rem; }
.info-list span { color: var(--muted); font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.06em; }
.info-list a:hover { color: var(--gold); }
.social-row { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 18px; }
.social-link { padding: 7px 12px; border-radius: 8px; border: 1px solid var(--border); background: var(--elevated); color: var(--gold); font-size: 0.82rem; font-weight: 600; }
.contact-form { display: grid; gap: 12px; }
.contact-form input, .contact-form textarea { width: 100%; padding: 11px 14px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.14); background: var(--bg); color: var(--text); font: inherit; font-size: 0.92rem; }
.contact-form input:focus, .contact-form textarea:focus { outline: none; border-color: var(--gold); }
.form-msg { color: var(--gold); font-size: 0.88rem; min-height: 20px; }
.site-footer { padding: 28px 6%; border-top: 1px solid rgba(255,255,255,0.08); color: var(--muted); font-size: 0.86rem; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 12px; }
@media (max-width: 820px) {
  .site-nav { display: none; }
  .hero, .contact-grid { grid-template-columns: 1fr; padding: 36px 5%; }
  .section { padding: 40px 5%; }
  .site-header { padding: 12px 5%; }
  .brand-name { max-width: 170px; }
}`;

  const js = `document.addEventListener('DOMContentLoaded', () => {
  const form = document.querySelector('#contactForm');
  const msg = document.querySelector('#formMessage');
  if (form && msg) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = form.querySelector('[name="name"]')?.value?.trim() || 'Guest';
      msg.textContent = 'Thank you, ' + name + '. Your message is ready for confirmation.';
      form.reset();
    });
  }
  ${
    opts.include3DShowcase
      ? `document.querySelectorAll('.tilt-3d').forEach((card) => {
    card.addEventListener('mousemove', (e) => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      card.style.transform = 'perspective(900px) rotateX(' + (-y * 8).toFixed(2) + 'deg) rotateY(' + (x * 8).toFixed(2) + 'deg) translateY(-3px)';
    });
    card.addEventListener('mouseleave', () => {
      card.style.transform = '';
    });
  });`
      : ''
  }
});`;

  return {
    html,
    css,
    js,
    source: 'auto',
    title: rawName,
    seoTitle: `${rawName} — ${opts.category}`.slice(0, 160),
    seoDescription: (opts.description.trim() || `${rawName} ${opts.category} with direct WhatsApp ordering.`).slice(0, 360),
    seoKeywords: [rawName, opts.category, 'WhatsApp ordering', 'business website'].join(', ').slice(0, 300),
  };
}

export function CreateWebsitePage({
  uid,
  lang,
  health,
  onCreated,
  onOpenEditor,
}: {
  uid: string;
  lang?: Language;
  health?: ServerHealth | null;
  onCreated: (project: Project) => void;
  onOpenEditor?: (project: Project) => void;
}) {
  // Dropzone upload state
  const [isDragging, setIsDragging] = useState(false);
  const [parsingFiles, setParsingFiles] = useState(false);
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFileItem[]>([]);
  const browseInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const heroInputRef = useRef<HTMLInputElement | null>(null);

  // 01. Business Identity
  const [businessName, setBusinessName] = useState('');
  const [category, setCategory] = useState(BUSINESS_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [contentLanguage, setContentLanguage] = useState(CONTENT_LANGUAGES[0].value);
  const [include3DShowcase, setInclude3DShowcase] = useState(true);

  // 02. Contact, Location & Hours
  const [phone, setPhone] = useState('+91');
  const [whatsapp, setWhatsapp] = useState('91');
  const [email, setEmail] = useState('');
  const [openingHours, setOpeningHours] = useState('Mon – Sat: 10:00 AM – 8:30 PM');
  const [address, setAddress] = useState('Shop No. 4, Jubilee Hills, Hyderabad,');

  // 03. Logo & Hero Visuals
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const [logoName, setLogoName] = useState<string>('');
  const [selectedHeroId, setSelectedHeroId] = useState<string>(HERO_PRESETS[0].id);
  const [customHeroDataUrl, setCustomHeroDataUrl] = useState<string | null>(null);

  // 04. Products, Prices & Services
  const [products, setProducts] = useState<ProductDraft[]>([
    { id: 'prod-1', name: '', price: '', description: '' },
  ]);

  // 05. Social Media Links
  const [instagramUrl, setInstagramUrl] = useState('');
  const [facebookUrl, setFacebookUrl] = useState('');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');

  // Generation, preview & persistence state
  const [generated, setGenerated] = useState<GeneratedBundle | null>(null);
  const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile'>('desktop');
  const [aiLoading, setAiLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedProject, setSavedProject] = useState<Project | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  const renderDeleteBtn = (id: string, onAccept: () => void, label = 'Delete', small = false) => {
    const cls = small ? 'px-2.5 py-1.5 min-h-[34px] text-xs' : 'px-3.5 py-2 min-h-[40px] text-sm';
    if (confirmDeleteId === id) {
      return (
        <div className="inline-flex items-center gap-1.5 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => {
              onAccept();
              setConfirmDeleteId(null);
            }}
            className={`inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer whitespace-nowrap ${cls}`}
          >
            <Check className="w-3.5 h-3.5" />
            Accept Delete
          </button>
          <button
            type="button"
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

  const resetAllForm = () => {
    setUploadedFiles([]);
    setBusinessName('');
    setCategory(BUSINESS_CATEGORIES[0]);
    setDescription('');
    setContentLanguage(CONTENT_LANGUAGES[0].value);
    setInclude3DShowcase(true);
    setPhone('+91');
    setWhatsapp('91');
    setEmail('');
    setOpeningHours('Mon – Sat: 10:00 AM – 8:30 PM');
    setAddress('');
    setLogoDataUrl(null);
    setLogoName('');
    setSelectedHeroId(HERO_PRESETS[0].id);
    setCustomHeroDataUrl(null);
    setProducts([{ id: `prod-${Date.now()}`, name: '', price: '', description: '' }]);
    setInstagramUrl('');
    setFacebookUrl('');
    setYoutubeUrl('');
    setLinkedinUrl('');
    setGenerated(null);
    setSavedProject(null);
    setNotice({ type: 'info', message: 'All website form fields, uploads, and preview cleared.' });
  };

  const initials = useMemo(() => getInitials(businessName), [businessName]);

  const activeHeroUrl = useMemo(() => {
    if (customHeroDataUrl && selectedHeroId === 'custom') return customHeroDataUrl;
    const preset = HERO_PRESETS.find((p) => p.id === selectedHeroId);
    return preset ? preset.src : HERO_PRESETS[0].src;
  }, [customHeroDataUrl, selectedHeroId]);

  const effectiveBundle = useMemo<GeneratedBundle | null>(() => {
    if (generated) return generated;
    if (uploadedFiles.some((f) => f.kind === 'html' || f.kind === 'css' || f.kind === 'js')) {
      const htmlFile =
        uploadedFiles.find((f) => f.kind === 'html' && f.name.toLowerCase() === 'index.html') ||
        uploadedFiles.find((f) => f.kind === 'html');
      const cssCombined = uploadedFiles
        .filter((f) => f.kind === 'css')
        .map((f) => f.text || '')
        .join('\n\n');
      const jsCombined = uploadedFiles
        .filter((f) => f.kind === 'js')
        .map((f) => f.text || '')
        .join('\n\n');
      const bodyHtml = inlineUploadedImages(extractBodyContent(htmlFile?.text || ''), uploadedFiles);
      return {
        html: bodyHtml,
        css: cssCombined,
        js: jsCombined,
        source: 'upload',
        title: businessName.trim() || htmlFile?.name.replace(/\.html?$/i, '') || 'Uploaded Website',
      };
    }
    return null;
  }, [generated, uploadedFiles, businessName]);

  const processUploadedFiles = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;
    setParsingFiles(true);
    setNotice(null);
    try {
      const nextItems: UploadedFileItem[] = [];
      for (const file of incoming) {
        const lower = file.name.toLowerCase();
        if (lower.endsWith('.zip')) {
          const zip = await JSZip.loadAsync(file);
          const entries = Object.values(zip.files);
          for (const entry of entries) {
            if (entry.dir || entry.name.startsWith('__MACOSX/')) continue;
            const entryName = entry.name.split('/').pop() || entry.name;
            const eLower = entryName.toLowerCase();
            if (eLower.endsWith('.html') || eLower.endsWith('.htm')) {
              const text = await entry.async('string');
              nextItems.push({
                id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
                name: entryName,
                path: entry.name,
                kind: 'html',
                size: text.length,
                text,
              });
            } else if (eLower.endsWith('.css')) {
              const text = await entry.async('string');
              nextItems.push({
                id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
                name: entryName,
                path: entry.name,
                kind: 'css',
                size: text.length,
                text,
              });
            } else if (eLower.endsWith('.js')) {
              const text = await entry.async('string');
              nextItems.push({
                id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
                name: entryName,
                path: entry.name,
                kind: 'js',
                size: text.length,
                text,
              });
            } else if (isImagePath(entryName)) {
              const base64 = await entry.async('base64');
              const mime = imageMimeFromName(entryName);
              const blob = await entry.async('blob');
              nextItems.push({
                id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
                name: entryName,
                path: entry.name,
                kind: 'image',
                size: blob.size,
                dataUrl: `data:${mime};base64,${base64}`,
                blob,
              });
            }
          }
        } else if (lower.endsWith('.html') || lower.endsWith('.htm')) {
          const text = await readFileAsText(file);
          nextItems.push({
            id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
            name: file.name,
            path: file.name,
            kind: 'html',
            size: file.size,
            text,
          });
        } else if (lower.endsWith('.css')) {
          const text = await readFileAsText(file);
          nextItems.push({
            id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
            name: file.name,
            path: file.name,
            kind: 'css',
            size: file.size,
            text,
          });
        } else if (lower.endsWith('.js')) {
          const text = await readFileAsText(file);
          nextItems.push({
            id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
            name: file.name,
            path: file.name,
            kind: 'js',
            size: file.size,
            text,
          });
        } else if (file.type.startsWith('image/') || isImagePath(file.name)) {
          const dataUrl = await readFileAsDataUrl(file);
          nextItems.push({
            id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
            name: file.name,
            path: file.name,
            kind: 'image',
            size: file.size,
            dataUrl,
            blob: file,
          });
        }
      }

      if (nextItems.length === 0) {
        setNotice({
          type: 'error',
          message: 'No supported website files found. Upload HTML, CSS, JS, ZIP, or image files.',
        });
        return;
      }

      const merged = [...uploadedFiles, ...nextItems];
      setUploadedFiles(merged);
      const htmlFile =
        merged.find((f) => f.kind === 'html' && f.name.toLowerCase() === 'index.html') ||
        merged.find((f) => f.kind === 'html');
      if (htmlFile) {
        const cssCombined = merged
          .filter((f) => f.kind === 'css')
          .map((f) => f.text || '')
          .join('\n\n');
        const jsCombined = merged
          .filter((f) => f.kind === 'js')
          .map((f) => f.text || '')
          .join('\n\n');
        setGenerated({
          html: inlineUploadedImages(extractBodyContent(htmlFile.text || ''), merged),
          css: cssCombined,
          js: jsCombined,
          source: 'upload',
          title: businessName.trim() || htmlFile.name.replace(/\.html?$/i, '') || 'Uploaded Website',
        });
      }
      setSavedProject(null);
      setNotice({
        type: 'success',
        message: `Loaded ${nextItems.length} file${nextItems.length === 1 ? '' : 's'} into the workspace preview.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to extract uploaded website files.',
      });
    } finally {
      setParsingFiles(false);
    }
  };

  const removeUploadedFile = (id: string) => {
    setUploadedFiles((prev) => prev.filter((item) => item.id !== id));
    if (generated?.source === 'upload') setGenerated(null);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      void processUploadedFiles(e.dataTransfer.files);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 150 * 1024) {
      setNotice({
        type: 'info',
        message: 'Logo added for preview and ZIP download. Keep logos under 150 KB for smooth cloud saving.',
      });
    }
    const url = await readFileAsDataUrl(file);
    setLogoDataUrl(url);
    setLogoName(file.name);
    e.target.value = '';
  };

  const handleHeroUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 150 * 1024) {
      setNotice({
        type: 'info',
        message: 'Hero photo loaded for preview and ZIP download. Large embedded images may need compressing before cloud save.',
      });
    }
    const url = await readFileAsDataUrl(file);
    setCustomHeroDataUrl(url);
    setSelectedHeroId('custom');
    e.target.value = '';
  };

  const addProductRow = () => {
    setProducts((prev) => [
      ...prev,
      { id: `prod-${Date.now()}-${prev.length + 1}`, name: '', price: '', description: '' },
    ]);
  };

  const updateProductRow = (id: string, patch: Partial<ProductDraft>) => {
    setProducts((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const removeProductRow = (id: string) => {
    setProducts((prev) =>
      prev.length <= 1
        ? [{ id: `prod-${Date.now()}`, name: '', price: '', description: '' }]
        : prev.filter((row) => row.id !== id)
    );
  };

  const handleAutoGenerate = () => {
    setNotice(null);
    if (!businessName.trim()) {
      setNotice({ type: 'error', message: 'Please enter your Business Name before generating the website.' });
      return;
    }
    const bundle = buildGeneratedBusinessSite({
      businessName,
      category,
      description,
      contentLanguage,
      include3DShowcase,
      phone,
      whatsapp,
      email,
      openingHours,
      address,
      logoDataUrl,
      heroImageUrl: activeHeroUrl,
      products,
      instagramUrl,
      facebookUrl,
      youtubeUrl,
      linkedinUrl,
    });
    setGenerated(bundle);
    setSavedProject(null);
    setNotice({
      type: 'success',
      message: `Generated responsive website for ${businessName.trim()} with ${
        include3DShowcase ? '3D interactive showcase, ' : ''
      }products, WhatsApp ordering, and SEO metadata.`,
    });
  };

  const handleAiGenerate = async () => {
    setNotice(null);
    if (!businessName.trim()) {
      setNotice({ type: 'error', message: 'Please enter your Business Name before generating with AI.' });
      return;
    }

    const validProducts = products
      .filter((p) => p.name.trim())
      .map((p) => `${p.name.trim()} (${p.price.trim() || 'Price on request'}) — ${p.description.trim() || 'Standard offering'}`)
      .join('; ');

    const socialSummary = [
      instagramUrl && `Instagram: ${instagramUrl}`,
      facebookUrl && `Facebook: ${facebookUrl}`,
      youtubeUrl && `YouTube: ${youtubeUrl}`,
      linkedinUrl && `LinkedIn: ${linkedinUrl}`,
    ]
      .filter(Boolean)
      .join(', ');

    const langObj = CONTENT_LANGUAGES.find((l) => l.value === contentLanguage);
    const apiLang: Language = langObj?.apiLang || lang || 'en';

    const prompt = [
      `Build a complete responsive business website for "${businessName.trim()}" (${category}).`,
      `Description: ${description.trim() || `Modern ${category} business serving local and online customers.`}`,
      `Content Language: ${contentLanguage}.`,
      include3DShowcase ? 'Include smooth CSS 3D perspective hover tilt effects on featured product cards.' : '',
      `Contact Phone: ${phone.trim() || 'not provided'}. WhatsApp: ${whatsapp.trim() || 'not provided'}. Email: ${email.trim() || 'not provided'}.`,
      `Opening Hours: ${openingHours.trim() || 'not provided'}. Address: ${address.trim() || 'not provided'}.`,
      validProducts ? `Products & Services: ${validProducts}.` : '',
      socialSummary ? `Social Media: ${socialSummary}.` : '',
      'Include a dark purple and brushed gold palette, sticky header, hero banner, product/service cards with WhatsApp order buttons, contact/hours section, and footer.',
    ]
      .filter(Boolean)
      .join('\n');

    setAiLoading(true);
    try {
      const res = await fetch('/api/ai/generate-website', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          websiteType: category,
          brandName: businessName.trim(),
          language: apiLang,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.result) {
        setNotice({
          type: 'error',
          message:
            data.error ||
            'AI website generation is unavailable right now. Check server Gemini API configuration or use Generate Website Automatically.',
        });
        return;
      }
      setGenerated({
        html: data.result.html || '',
        css: data.result.css || '',
        js: data.result.js || '',
        source: 'ai',
        title: data.result.title || businessName.trim(),
        seoTitle: data.result.seoTitle,
        seoDescription: data.result.seoDescription,
        seoKeywords: data.result.seoKeywords,
      });
      setSavedProject(null);
      setNotice({
        type: 'success',
        message: 'Website copy and code generated successfully with Gemini AI.',
      });
    } catch (err) {
      setNotice({
        type: 'error',
        message:
          err instanceof Error
            ? `AI request failed: ${err.message}`
            : 'Network error calling AI website generator.',
      });
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveProject = async () => {
    setNotice(null);
    const active =
      effectiveBundle ||
      (businessName.trim()
        ? buildGeneratedBusinessSite({
            businessName,
            category,
            description,
            contentLanguage,
            include3DShowcase,
            phone,
            whatsapp,
            email,
            openingHours,
            address,
            logoDataUrl,
            heroImageUrl: activeHeroUrl,
            products,
            instagramUrl,
            facebookUrl,
            youtubeUrl,
            linkedinUrl,
          })
        : null);

    if (!active) {
      setNotice({
        type: 'error',
        message: 'Enter your Business Name or upload website files before saving a project.',
      });
      return;
    }

    if (active.html.length > 195000) {
      setNotice({
        type: 'error',
        message:
          'This website HTML exceeds the 200 KB cloud save limit (likely due to large embedded images). You can download the complete ZIP right now, or use smaller images to save in My Projects.',
      });
      return;
    }

    if (active.css.length > 98000 || active.js.length > 98000) {
      setNotice({
        type: 'error',
        message:
          'CSS or JavaScript exceeds the 100 KB cloud save limit. You can still download the complete ZIP directly.',
      });
      return;
    }

    setSaving(true);
    try {
      const cleanName = (businessName.trim() || active.title || 'New Business Website').slice(0, 120);
      const payload = {
        name: cleanName,
        businessName: cleanName,
        category: category.slice(0, 60),
        description: (description.trim() || `${cleanName} — ${category}`).slice(0, 1200),
        theme: active.source === 'ai' ? 'AI Generated' : active.source === 'upload' ? 'Uploaded Files' : 'Plum & Gold',
        pages: ['Home', 'About', 'Products', 'Contact'],
        html: active.html,
        css: active.css,
        js: active.js,
        status: 'draft' as const,
        whatsapp: whatsapp.trim().slice(0, 40),
        contactEmail: email.trim().slice(0, 180),
        contactPhone: phone.trim().slice(0, 40),
        seoTitle: (active.seoTitle || `${cleanName} — ${category}`).slice(0, 160),
        seoDescription: (active.seoDescription || description.trim() || `${cleanName} official business website.`).slice(0, 360),
        seoKeywords: (active.seoKeywords || `${cleanName}, ${category}, WhatsApp`).slice(0, 300),
      };
      const id = await createProject(uid, payload);
      const saved: Project = { id, ownerId: uid, ...payload };
      setSavedProject(saved);
      setGenerated(active);
      onCreated(saved);
      setNotice({ type: 'success', message: `Saved "${cleanName}" to My Projects.` });
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to save project to cloud database.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadZip = async () => {
    const active =
      effectiveBundle ||
      (businessName.trim()
        ? buildGeneratedBusinessSite({
            businessName,
            category,
            description,
            contentLanguage,
            include3DShowcase,
            phone,
            whatsapp,
            email,
            openingHours,
            address,
            logoDataUrl,
            heroImageUrl: activeHeroUrl,
            products,
            instagramUrl,
            facebookUrl,
            youtubeUrl,
            linkedinUrl,
          })
        : null);

    if (!active) {
      setNotice({
        type: 'error',
        message: 'Generate a website or upload website files before downloading the ZIP package.',
      });
      return;
    }

    const zip = new JSZip();
    const cleanTitle = (businessName.trim() || active.title || 'website').replace(/[<>]/g, '');
    const slug = cleanTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'website';
    const descAttr = (active.seoDescription || description.trim() || `${cleanTitle} — built with Software Developer Lakshmi`).replace(/"/g, '&quot;');
    const kwAttr = (active.seoKeywords || `${cleanTitle}, ${category}`).replace(/"/g, '&quot;');

    const indexHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${cleanTitle}</title>
  <meta name="description" content="${descAttr}" />
  <meta name="keywords" content="${kwAttr}" />
  <link rel="stylesheet" href="styles.css" />
</head>
<body>
${active.html}
<script src="script.js"></script>
</body>
</html>`;

    zip.file('index.html', indexHtml);
    zip.file('styles.css', active.css || '');
    zip.file('script.js', active.js || '');
    zip.file('sitemap.xml', generateSitemapXml('https://example.com', ['Home', 'About', 'Products', 'Contact']));
    zip.file('robots.txt', generateRobotsTxt('https://example.com'));
    zip.file(
      'README.md',
      `# ${cleanTitle}\n\nGenerated with Software Developer Lakshmi.\n\n## Files\n- index.html\n- styles.css\n- script.js\n- sitemap.xml\n- robots.txt\n`
    );

    const imageFiles = uploadedFiles.filter((f) => f.kind === 'image' && f.blob);
    for (const img of imageFiles) {
      zip.file(img.path || `images/${img.name}`, img.blob!);
    }

    const blob = await zip.generateAsync({ type: 'blob' });
    triggerDownload(blob, `${slug}.zip`);
    setNotice({ type: 'success', message: `Downloaded ${slug}.zip.` });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Create New Business Website"
        subtitle="Enter your business details below to automatically generate a complete responsive website with products, WhatsApp ordering, SEO, and optional 3D showcase."
        action={
          <>
            <SubtleButton onClick={handleDownloadZip}>
              <Download className="w-4 h-4" />
              Download ZIP
            </SubtleButton>
            {savedProject && onOpenEditor && (
              <SubtleButton onClick={() => onOpenEditor(savedProject)}>
                <Edit3 className="w-4 h-4" />
                Edit in Code Editor
              </SubtleButton>
            )}
            <GoldButton onClick={handleSaveProject} disabled={saving}>
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {saving ? 'Saving…' : 'Save Project'}
            </GoldButton>
            {renderDeleteBtn('header-reset', resetAllForm, 'Delete')}
          </>
        }
      />

      {notice && (
        <NoticeBanner
          type={notice.type}
          message={notice.message}
          onClose={() => setNotice(null)}
        />
      )}

      <div className="grid xl:grid-cols-12 gap-6 items-start">
        {/* Main Builder Flow Column */}
        <div className="xl:col-span-6 space-y-5">
          {/* Drag & Drop Website Upload Card */}
          <Panel className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1.5 min-w-0">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--accent-gold)]">
                  <UploadCloud className="w-4 h-4 shrink-0" />
                  <span>Drag &amp; Drop Website Upload</span>
                </div>
                <h2 className="text-xl font-semibold text-[var(--text-primary)] tracking-tight">
                  Upload Existing Website Files
                </h2>
                <p className="text-sm text-[var(--text-secondary)]">
                  Drop your HTML, CSS, JavaScript, ZIP archive, and images here to preview, edit, save, or export as a ZIP.
                </p>
              </div>
              {renderDeleteBtn(
                'clear-uploads',
                () => {
                  setUploadedFiles([]);
                  if (generated?.source === 'upload') setGenerated(null);
                  setNotice({ type: 'info', message: 'Cleared uploaded website files.' });
                },
                'Delete',
                true
              )}
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`rounded-xl border-2 border-dashed p-6 sm:p-8 text-center transition-colors ${
                isDragging
                  ? 'border-[var(--accent-gold)] bg-[#22133c]'
                  : 'border-[var(--accent-gold)]/45 bg-[var(--bg-canvas)]/70'
              }`}
            >
              <input
                ref={browseInputRef}
                type="file"
                multiple
                accept=".html,.htm,.css,.js,.zip,.png,.jpg,.jpeg,.webp,.gif,.svg,.ico,image/*"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) void processUploadedFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <div className="mx-auto w-14 h-14 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center mb-4">
                {parsingFiles ? (
                  <Loader2 className="w-7 h-7 animate-spin text-[var(--accent-gold)]" />
                ) : (
                  <UploadCloud className="w-7 h-7 text-[var(--accent-gold)]" />
                )}
              </div>
              <p className="text-base font-semibold text-[var(--text-primary)]">
                Drag and drop your website files here.
              </p>
              <p className="mt-1.5 text-xs text-[var(--text-secondary)] max-w-sm mx-auto leading-relaxed">
                Supports index.html, style.css, script.js, ZIP archives, and images (PNG, JPG, WebP, GIF, SVG, ICO).
              </p>
              <div className="mt-5">
                <GoldButton
                  type="button"
                  onClick={() => browseInputRef.current?.click()}
                  disabled={parsingFiles}
                  className="w-full sm:w-auto sm:min-w-[210px]"
                >
                  <FolderOpen className="w-4 h-4" />
                  Browse Files
                </GoldButton>
              </div>
            </div>

            {uploadedFiles.length > 0 && (
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>{uploadedFiles.length} file{uploadedFiles.length === 1 ? '' : 's'} loaded</span>
                  <button
                    type="button"
                    onClick={() => {
                      setUploadedFiles([]);
                      if (generated?.source === 'upload') setGenerated(null);
                    }}
                    className="text-[var(--accent-gold)] hover:underline cursor-pointer"
                  >
                    Clear All
                  </button>
                </div>
                <div className="grid gap-1.5 max-h-40 overflow-y-auto pr-1">
                  {uploadedFiles.map((f) => (
                    <div
                      key={f.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {f.kind === 'image' ? (
                          <FileImage className="w-4 h-4 text-[var(--accent-gold)] shrink-0" />
                        ) : (
                          <FileCode2 className="w-4 h-4 text-[var(--accent-gold)] shrink-0" />
                        )}
                        <span className="truncate text-[var(--text-primary)]">{f.path}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[var(--text-muted)]">{formatBytes(f.size)}</span>
                        <button
                          type="button"
                          onClick={() => removeUploadedFile(f.id)}
                          aria-label={`Remove ${f.name}`}
                          className="p-0.5 text-[var(--text-muted)] hover:text-rose-300 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Panel>

          {/* 01. Business Identity */}
          <Panel className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[var(--accent-gold)]">01. Business Identity</h2>
              {renderDeleteBtn(
                'clear-sec1',
                () => {
                  setBusinessName('');
                  setCategory(BUSINESS_CATEGORIES[0]);
                  setDescription('');
                  setContentLanguage(CONTENT_LANGUAGES[0].value);
                  setInclude3DShowcase(true);
                  setNotice({ type: 'info', message: 'Cleared 01. Business Identity fields.' });
                },
                'Delete',
                true
              )}
            </div>

            <div>
              <FieldLabel htmlFor="biz-name">Business Name *</FieldLabel>
              <input
                id="biz-name"
                className={inputCls}
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="e.g., Sri Lakshmi Silk Emporium"
                maxLength={120}
              />
            </div>

            <div>
              <FieldLabel htmlFor="biz-category">Business Category</FieldLabel>
              <select
                id="biz-category"
                className={inputCls}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {BUSINESS_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <FieldLabel htmlFor="biz-desc">Business Description</FieldLabel>
              <textarea
                id="biz-desc"
                rows={4}
                className={inputCls}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what makes your business special, your key products/services, and target customers..."
                maxLength={1200}
              />
            </div>

            <div>
              <FieldLabel htmlFor="biz-lang">Website Content Language</FieldLabel>
              <select
                id="biz-lang"
                className={inputCls}
                value={contentLanguage}
                onChange={(e) => setContentLanguage(e.target.value)}
              >
                {CONTENT_LANGUAGES.map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3.5 cursor-pointer hover:border-[var(--accent-gold)]/50 transition-colors">
              <span className="text-sm font-medium text-[var(--text-primary)]">
                Include 3D Interactive Product Showcase
              </span>
              <input
                type="checkbox"
                checked={include3DShowcase}
                onChange={(e) => setInclude3DShowcase(e.target.checked)}
                className="sr-only"
              />
              <span
                className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                  include3DShowcase
                    ? 'bg-[var(--accent-gold)] border-[var(--accent-gold)] text-[#0c0716]'
                    : 'bg-[var(--bg-elevated)] border-[var(--border-strong)] text-transparent'
                }`}
              >
                <Check className="w-4 h-4 stroke-[3]" />
              </span>
            </label>
          </Panel>

          {/* 02. Contact, Location & Hours */}
          <Panel className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[var(--accent-gold)]">
                02. Contact, Location &amp; Hours
              </h2>
              {renderDeleteBtn(
                'clear-sec2',
                () => {
                  setPhone('+91');
                  setWhatsapp('91');
                  setEmail('');
                  setOpeningHours('');
                  setAddress('');
                  setNotice({ type: 'info', message: 'Cleared 02. Contact, Location & Hours fields.' });
                },
                'Delete',
                true
              )}
            </div>

            <div>
              <FieldLabel htmlFor="biz-phone">Phone Number</FieldLabel>
              <input
                id="biz-phone"
                className={inputCls}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91"
                maxLength={40}
              />
            </div>

            <div>
              <FieldLabel htmlFor="biz-wa">WhatsApp Number (with country code)</FieldLabel>
              <input
                id="biz-wa"
                className={inputCls}
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="91"
                maxLength={40}
              />
            </div>

            <div>
              <FieldLabel htmlFor="biz-email">Business Email</FieldLabel>
              <input
                id="biz-email"
                type="email"
                className={inputCls}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="contact@yourbusiness.in"
                maxLength={180}
              />
            </div>

            <div>
              <FieldLabel htmlFor="biz-hours">Opening Hours</FieldLabel>
              <input
                id="biz-hours"
                className={inputCls}
                value={openingHours}
                onChange={(e) => setOpeningHours(e.target.value)}
                placeholder="Mon – Sat: 10:00 AM – 8:30 PM"
              />
            </div>

            <div>
              <FieldLabel htmlFor="biz-address">Business Address</FieldLabel>
              <input
                id="biz-address"
                className={inputCls}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Shop No. 4, Jubilee Hills, Hyderabad,"
              />
            </div>
          </Panel>

          {/* 03. Logo & Hero Visuals */}
          <Panel className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[var(--accent-gold)]">
                03. Logo &amp; Hero Visuals
              </h2>
              {renderDeleteBtn(
                'clear-sec3',
                () => {
                  setLogoDataUrl(null);
                  setLogoName('');
                  setCustomHeroDataUrl(null);
                  setSelectedHeroId(HERO_PRESETS[0].id);
                  setNotice({ type: 'info', message: 'Removed uploaded logo and custom hero photo.' });
                },
                'Delete',
                true
              )}
            </div>

            <div className="space-y-2.5">
              <FieldLabel>Business Logo (Optional)</FieldLabel>
              <div className="flex items-center gap-3 flex-wrap">
                <div className="w-16 h-16 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex items-center justify-center overflow-hidden shrink-0">
                  {logoDataUrl ? (
                    <img src={logoDataUrl} alt="Business logo" className="w-full h-full object-cover" />
                  ) : (
                    <span className="font-serif text-xl font-bold text-[var(--accent-gold)] tracking-wide">
                      {initials}
                    </span>
                  )}
                </div>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleLogoUpload(e)}
                />
                <SubtleButton type="button" onClick={() => logoInputRef.current?.click()}>
                  <Upload className="w-4 h-4" />
                  Upload Logo
                </SubtleButton>
                {logoDataUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setLogoDataUrl(null);
                      setLogoName('');
                    }}
                    className="text-xs text-[var(--text-muted)] hover:text-rose-300 cursor-pointer"
                  >
                    Remove {logoName ? `(${logoName})` : ''}
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2.5">
              <FieldLabel>Hero Cover Photo</FieldLabel>
              <div className="flex flex-col items-start gap-2.5">
                {HERO_PRESETS.map((preset) => {
                  const active = selectedHeroId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setSelectedHeroId(preset.id)}
                      className={`px-3.5 py-2 rounded-lg border text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[var(--bg-elevated)] border-[var(--accent-gold)] text-[var(--accent-gold)]'
                          : 'bg-[var(--bg-canvas)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--accent-gold)]/50'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
                <input
                  ref={heroInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleHeroUpload(e)}
                />
                <SubtleButton
                  type="button"
                  onClick={() => heroInputRef.current?.click()}
                  className={
                    selectedHeroId === 'custom'
                      ? 'border-[var(--accent-gold)] text-[var(--accent-gold)]'
                      : ''
                  }
                >
                  <Upload className="w-4 h-4" />
                  {customHeroDataUrl ? 'Change Custom Photo' : 'Upload Photo'}
                </SubtleButton>
              </div>
              <div className="mt-2 rounded-xl overflow-hidden border border-[var(--border-subtle)] aspect-[16/9] bg-[var(--bg-canvas)]">
                <img
                  src={activeHeroUrl}
                  alt="Selected hero cover preview"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </Panel>

          {/* 04. Products, Prices & Services */}
          <Panel className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[var(--accent-gold)] leading-snug">
                04. Products, Prices &amp; Services
              </h2>
              <div className="flex items-center gap-2 flex-wrap">
                <SubtleButton type="button" onClick={addProductRow} className="px-3 py-1.5 min-h-[34px] text-xs">
                  <Plus className="w-4 h-4" />
                  Add Product
                </SubtleButton>
                {renderDeleteBtn(
                  'clear-sec4',
                  () => {
                    setProducts([{ id: `prod-${Date.now()}`, name: '', price: '', description: '' }]);
                    setNotice({ type: 'info', message: 'Cleared all product entries.' });
                  },
                  'Delete All',
                  true
                )}
              </div>
            </div>

            <div className="space-y-3">
              {products.map((prod, idx) => (
                <div
                  key={prod.id}
                  className="rounded-xl bg-[var(--bg-elevated)]/65 border border-[var(--border-subtle)] p-4 space-y-3"
                >
                  <input
                    className={inputCls}
                    value={prod.name}
                    onChange={(e) => updateProductRow(prod.id, { name: e.target.value })}
                    placeholder={`Product / Service #${idx + 1} name`}
                  />
                  <input
                    className={`${inputCls} text-[var(--accent-gold)] font-semibold`}
                    value={prod.price}
                    onChange={(e) => updateProductRow(prod.id, { price: e.target.value })}
                    placeholder="₹1,999"
                  />
                  <input
                    className={inputCls}
                    value={prod.description}
                    onChange={(e) => updateProductRow(prod.id, { description: e.target.value })}
                    placeholder="Short description"
                  />
                  <div className="flex justify-end">
                    {renderDeleteBtn(
                      `prod-${prod.id}`,
                      () => removeProductRow(prod.id),
                      'Delete',
                      true
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Panel>

          {/* 05. Social Media Links */}
          <Panel className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[var(--accent-gold)]">
                05. Social Media Links
              </h2>
              {renderDeleteBtn(
                'clear-sec5',
                () => {
                  setInstagramUrl('');
                  setFacebookUrl('');
                  setYoutubeUrl('');
                  setLinkedinUrl('');
                  setNotice({ type: 'info', message: 'Cleared 05. Social Media Links.' });
                },
                'Delete',
                true
              )}
            </div>

            <div className="space-y-3">
              <input
                type="url"
                className={inputCls}
                value={instagramUrl}
                onChange={(e) => setInstagramUrl(e.target.value)}
                placeholder="Instagram URL (https://instagram.com/...)"
              />
              <input
                type="url"
                className={inputCls}
                value={facebookUrl}
                onChange={(e) => setFacebookUrl(e.target.value)}
                placeholder="Facebook URL (https://facebook.com/...)"
              />
              <input
                type="url"
                className={inputCls}
                value={youtubeUrl}
                onChange={(e) => setYoutubeUrl(e.target.value)}
                placeholder="YouTube URL (https://youtube.com/...)"
              />
              <input
                type="url"
                className={inputCls}
                value={linkedinUrl}
                onChange={(e) => setLinkedinUrl(e.target.value)}
                placeholder="LinkedIn URL (https://linkedin.com/...)"
              />
            </div>
          </Panel>

          {/* Bottom Dual Generation Buttons */}
          <div className="space-y-3 pt-1">
            <GoldButton
              type="button"
              onClick={handleAutoGenerate}
              className="w-full min-h-[48px] text-base"
            >
              <Wand2 className="w-5 h-5" />
              Generate Website Automatically
            </GoldButton>

            <SubtleButton
              type="button"
              onClick={() => void handleAiGenerate()}
              disabled={aiLoading}
              className="w-full min-h-[48px] text-base border-[var(--border-strong)]"
            >
              {aiLoading ? (
                <Loader2 className="w-5 h-5 animate-spin text-[var(--accent-gold)]" />
              ) : (
                <Sparkles className="w-5 h-5 text-[var(--accent-gold)]" />
              )}
              {aiLoading ? 'Generating with AI…' : 'Generate & Write Copy with AI'}
            </SubtleButton>

            <div className="flex justify-end pt-1">
              {renderDeleteBtn('bottom-reset', resetAllForm, 'Delete All Form Data')}
            </div>
          </div>
        </div>

        {/* Sticky Live Preview & Export Column */}
        <div className="xl:col-span-6 xl:sticky xl:top-6 space-y-4">
          <Panel className="flex flex-col min-h-[560px]">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Live Website Preview
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {effectiveBundle
                    ? `${
                        effectiveBundle.source === 'ai'
                          ? 'AI Generated'
                          : effectiveBundle.source === 'upload'
                            ? 'Uploaded Files'
                            : 'Auto Generated'
                      } · ${effectiveBundle.title}`
                    : 'Upload files or generate your website to preview'}
                </p>
              </div>
              <div className="flex items-center gap-1.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-1">
                <button
                  type="button"
                  onClick={() => setPreviewMode('desktop')}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    previewMode === 'desktop'
                      ? 'bg-[var(--bg-elevated)] text-[var(--accent-gold)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                  Desktop
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('mobile')}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    previewMode === 'mobile'
                      ? 'bg-[var(--bg-elevated)] text-[var(--accent-gold)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  Mobile
                </button>
              </div>
            </div>

            {effectiveBundle ? (
              <div className="flex-1 flex justify-center bg-[var(--bg-canvas)] rounded-xl border border-[var(--border-subtle)] p-2 overflow-hidden">
                <iframe
                  title="Business Website Preview"
                  sandbox="allow-scripts"
                  srcDoc={buildSrcDocPreview(
                    effectiveBundle.html,
                    effectiveBundle.css,
                    effectiveBundle.js,
                    effectiveBundle.title
                  )}
                  className={`rounded-lg border border-[var(--border-subtle)] bg-[#0c0716] transition-all ${
                    previewMode === 'mobile'
                      ? 'w-[375px] max-w-full min-h-[600px]'
                      : 'w-full min-h-[600px]'
                  }`}
                />
              </div>
            ) : (
              <div className="flex-1 min-h-[460px] flex flex-col items-center justify-center text-center rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] p-8 gap-3">
                <Wand2 className="w-8 h-8 text-[var(--accent-gold)] opacity-80" />
                <div className="text-sm font-semibold text-[var(--text-primary)]">
                  Ready to Build Your Business Website
                </div>
                <p className="text-xs text-[var(--text-secondary)] max-w-sm leading-relaxed">
                  Upload existing HTML/CSS/JS/ZIP files above, or fill out sections 01–05 and press Generate Website Automatically to inspect your responsive preview here.
                </p>
              </div>
            )}

            <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] flex flex-wrap gap-2.5">
              <GoldButton onClick={handleSaveProject} disabled={saving}>
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save Project
              </GoldButton>
              <SubtleButton onClick={handleDownloadZip}>
                <Download className="w-4 h-4" />
                Download ZIP
              </SubtleButton>
              {savedProject && onOpenEditor && (
                <SubtleButton onClick={() => onOpenEditor(savedProject)}>
                  <Edit3 className="w-4 h-4" />
                  Edit in Code Editor
                </SubtleButton>
              )}
              {renderDeleteBtn(
                'preview-reset',
                () => {
                  setGenerated(null);
                  setSavedProject(null);
                  setNotice({ type: 'info', message: 'Cleared live preview.' });
                },
                'Delete'
              )}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
