export interface WebsiteTemplate {
  id: string;
  name: string;
  category: 'Business' | 'Restaurant' | 'Fashion' | 'Ecommerce' | 'Portfolio' | 'Agency' | 'Education' | 'Technology';
  tagline: string;
  accent: string;
  bg: string;
  imageUrl?: string;
  html: string;
  css: string;
  js: string;
}

export const GENERATED_IMAGES = {
  heroPlatform: '/src/assets/images/hero_platform_showcase_1797839209587.jpg',
  restaurant: '/src/assets/images/tpl_restaurant_dining_1797839209583.jpg',
  fashion: '/src/assets/images/tpl_fashion_silk_1797839210383.jpg',
  watch: '/src/assets/images/tpl_ecommerce_watch_1797839211873.jpg',
  agency: '/src/assets/images/tpl_agency_studio_1797839211713.jpg',
  avatar: '/src/assets/images/avatar_founder_lakshmi_1797839212179.jpg',
};

function makeTemplateCss(bg: string, surface: string, text: string, accent: string, muted: string): string {
  return `:root {
  --bg: ${bg};
  --surface: ${surface};
  --text: ${text};
  --accent: ${accent};
  --muted: ${muted};
}
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--text); line-height: 1.6; }
a { color: inherit; text-decoration: none; }
header { display: flex; align-items: center; justify-content: space-between; padding: 20px 6%; border-bottom: 1px solid rgba(255,255,255,0.08); position: sticky; top: 0; background: ${bg}ee; backdrop-filter: blur(8px); z-index: 10; }
.brand { font-size: 1.25rem; font-weight: 700; letter-spacing: -0.02em; }
nav { display: flex; gap: 24px; font-size: 0.92rem; color: var(--muted); }
nav a:hover { color: var(--accent); }
.btn { display: inline-block; padding: 11px 22px; background: var(--accent); color: #0a0612; border-radius: 8px; font-weight: 600; font-size: 0.92rem; border: none; cursor: pointer; }
.btn-outline { background: transparent; color: var(--text); border: 1px solid rgba(255,255,255,0.22); }
.hero { padding: 72px 6%; display: grid; grid-template-columns: 1.1fr 0.9fr; gap: 40px; align-items: center; }
.hero h1 { font-size: clamp(2rem, 4vw, 3.4rem); line-height: 1.12; margin-bottom: 18px; }
.hero p { color: var(--muted); font-size: 1.05rem; margin-bottom: 28px; max-width: 56ch; }
.hero-media { width: 100%; aspect-ratio: 4 / 3; border-radius: 14px; overflow: hidden; border: 1px solid rgba(255,255,255,0.1); background: var(--surface); display: flex; align-items: center; justify-content: center; }
.hero-media img { width: 100%; height: 100%; object-fit: cover; display: block; }
.section { padding: 64px 6%; border-top: 1px solid rgba(255,255,255,0.06); }
.section h2 { font-size: 1.85rem; margin-bottom: 12px; }
.section-sub { color: var(--muted); margin-bottom: 32px; max-width: 60ch; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 20px; }
.card { background: var(--surface); border: 1px solid rgba(255,255,255,0.08); border-radius: 12px; padding: 24px; }
.card h3 { font-size: 1.12rem; margin-bottom: 8px; }
.card p { color: var(--muted); font-size: 0.92rem; }
.price { font-size: 1.25rem; font-weight: 700; color: var(--accent); margin-top: 12px; }
.contact-form { max-width: 540px; display: grid; gap: 14px; }
input, textarea { width: 100%; padding: 12px 14px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.14); background: var(--surface); color: var(--text); font: inherit; }
.form-msg { color: var(--accent); font-size: 0.9rem; margin-top: 8px; }
footer { padding: 32px 6%; border-top: 1px solid rgba(255,255,255,0.08); color: var(--muted); font-size: 0.88rem; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 12px; }
@media (max-width: 768px) {
  .hero { grid-template-columns: 1fr; padding: 44px 5%; }
  nav { display: none; }
}`;
}

const COMMON_JS = `document.addEventListener('DOMContentLoaded', () => {
  const form = document.querySelector('#contactForm');
  const msg = document.querySelector('#formMessage');
  if (form && msg) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = form.querySelector('[name="name"]')?.value?.trim() || 'Guest';
      msg.textContent = 'Thank you, ' + name + '. Your inquiry has been received for preview.';
      form.reset();
    });
  }
});`;

function buildHtml(opts: {
  brand: string;
  headline: string;
  sub: string;
  cta: string;
  imageUrl?: string;
  sectionTitle: string;
  cards: { title: string; desc: string; extra?: string }[];
  whatsapp?: string;
}): string {
  const media = opts.imageUrl
    ? `<img src="${opts.imageUrl}" alt="${opts.brand}" />`
    : `<div style="padding:32px;text-align:center;"><div style="font-size:2rem;font-weight:700;color:var(--accent);">${opts.brand}</div><div style="color:var(--muted);margin-top:8px;">Modern Responsive Layout</div></div>`;

  const cardsHtml = opts.cards
    .map(
      (c) => `<div class="card"><h3>${c.title}</h3><p>${c.desc}</p>${c.extra ? `<div class="price">${c.extra}</div>` : ''}</div>`
    )
    .join('\n      ');

  const waHref = opts.whatsapp ? `https://wa.me/${opts.whatsapp.replace(/[^0-9]/g, '')}` : '#contact';

  return `<header>
  <a href="#top" class="brand">${opts.brand}</a>
  <nav>
    <a href="#highlights">Overview</a>
    <a href="#services">Offerings</a>
    <a href="#contact">Contact</a>
  </nav>
  <a href="${waHref}" class="btn">${opts.cta}</a>
</header>
<main id="top">
  <section class="hero">
    <div>
      <h1>${opts.headline}</h1>
      <p>${opts.sub}</p>
      <div style="display:flex;gap:12px;flex-wrap:wrap;">
        <a href="#services" class="btn">${opts.cta}</a>
        <a href="#contact" class="btn btn-outline">Contact Team</a>
      </div>
    </div>
    <div class="hero-media">${media}</div>
  </section>
  <section id="services" class="section">
    <h2>${opts.sectionTitle}</h2>
    <p class="section-sub">Crafted for mobile responsiveness, fast loading, and clear customer conversion.</p>
    <div class="grid">
      ${cardsHtml}
    </div>
  </section>
  <section id="contact" class="section">
    <h2>Get in Touch</h2>
    <p class="section-sub">Send your project details or booking request directly.</p>
    <form id="contactForm" class="contact-form">
      <input name="name" placeholder="Your Name" required />
      <input name="email" type="email" placeholder="Email Address" required />
      <textarea name="message" rows="4" placeholder="How can we help?" required></textarea>
      <button type="submit" class="btn">Send Message</button>
      <div id="formMessage" class="form-msg"></div>
    </form>
  </section>
</main>
<footer>
  <span>${opts.brand}</span>
  <span>Built with Software Developer Lakshmi</span>
</footer>`;
}

export const WEBSITE_TEMPLATES: WebsiteTemplate[] = [
  {
    id: 'tpl-business',
    name: 'Apex Advisory Group',
    category: 'Business',
    tagline: 'Executive corporate consulting layout with clear service pillars.',
    accent: '#eab308',
    bg: '#0c0814',
    imageUrl: GENERATED_IMAGES.agency,
    html: buildHtml({
      brand: 'Apex Advisory',
      headline: 'Strategic Software & Business Growth',
      sub: 'Helping regional enterprises modernize operations, cloud architecture, and digital customer channels.',
      cta: 'Book Consultation',
      imageUrl: GENERATED_IMAGES.agency,
      sectionTitle: 'Core Capabilities',
      cards: [
        { title: 'Process Digitization', desc: 'Turn manual billing and delivery sheets into fast cloud dashboards.' },
        { title: 'Customer Portals', desc: 'Give clients self-service tracking, quotes, and WhatsApp support.' },
        { title: 'SEO & Local Presence', desc: 'Search-ready structure tuned for Google Maps and mobile users.' },
      ],
    }),
    css: makeTemplateCss('#0c0814', '#160f24', '#f7f5fb', '#eab308', '#a99ec2'),
    js: COMMON_JS,
  },
  {
    id: 'tpl-restaurant',
    name: 'Kaveri Royal Kitchen',
    category: 'Restaurant',
    tagline: 'Moody fine dining showcase with signature menu pricing.',
    accent: '#f59e0b',
    bg: '#0d0907',
    imageUrl: GENERATED_IMAGES.restaurant,
    html: buildHtml({
      brand: 'Kaveri Royal Kitchen',
      headline: 'Heritage South Indian Dining Reimagined',
      sub: 'Slow-cooked coastal curries, aromatic dum biryani, and brass-platter hospitality crafted daily.',
      cta: 'Reserve Table',
      imageUrl: GENERATED_IMAGES.restaurant,
      sectionTitle: 'Signature Tasting Menu',
      cards: [
        { title: 'Nellore Prawn Curry', desc: 'Tamarind-spiced coastal gravy served with crisp appam.', extra: '₹540' },
        { title: 'Royal Dum Biryani', desc: 'Aged basmati layered with saffron and fresh mint.', extra: '₹480' },
        { title: 'Filter Coffee Panna Cotta', desc: 'Silky dark-roast decoction dessert with jaggery caramel.', extra: '₹280' },
      ],
    }),
    css: makeTemplateCss('#0d0907', '#1a120e', '#faf5ef', '#f59e0b', '#bda997'),
    js: COMMON_JS,
  },
  {
    id: 'tpl-fashion',
    name: 'Deccan Looms Couture',
    category: 'Fashion',
    tagline: 'Luxury handloom silk lookbook with plum and antique gold tones.',
    accent: '#eab308',
    bg: '#100614',
    imageUrl: GENERATED_IMAGES.fashion,
    html: buildHtml({
      brand: 'Deccan Looms',
      headline: 'Woven Gold, Timeless Silk Heritage',
      sub: 'Master-woven Kanjeevaram and Gadwal zari drapes direct from artisan clusters.',
      cta: 'Shop Collection',
      imageUrl: GENERATED_IMAGES.fashion,
      sectionTitle: 'Seasonal Releases',
      cards: [
        { title: 'Plum Zari Kanjeevaram', desc: 'Pure mulberry silk with antique temple border.', extra: '₹18,500' },
        { title: 'Obsidian Tissue Drape', desc: 'Hand-finished metallic weave for evening occasions.', extra: '₹14,200' },
        { title: 'Bridal Trousseau Set', desc: 'Custom monogramming and blouse tailoring included.', extra: '₹32,000' },
      ],
    }),
    css: makeTemplateCss('#100614', '#1d0d24', '#faf5fc', '#eab308', '#b8a1c4'),
    js: COMMON_JS,
  },
  {
    id: 'tpl-ecommerce',
    name: 'Chronos Obsidian Store',
    category: 'Ecommerce',
    tagline: 'High-contrast product storefront built for WhatsApp ordering.',
    accent: '#facc15',
    bg: '#08080b',
    imageUrl: GENERATED_IMAGES.watch,
    html: buildHtml({
      brand: 'Chronos Obsidian',
      headline: 'Precision Minimalist Timepieces',
      sub: 'Brushed gold bezels, sapphire crystals, and 100m water resistance engineered for daily wear.',
      cta: 'Order Now',
      imageUrl: GENERATED_IMAGES.watch,
      sectionTitle: 'Featured Watches',
      cards: [
        { title: 'Aurum Field 40mm', desc: 'Brushed gold case with matte obsidian dial.', extra: '₹12,990' },
        { title: 'Meridian Auto', desc: 'Automatic movement with exhibition sapphire caseback.', extra: '₹24,500' },
        { title: 'Nocturne Slim', desc: 'Ultra-thin 6.8mm profile with Italian leather strap.', extra: '₹9,800' },
      ],
    }),
    css: makeTemplateCss('#08080b', '#14141b', '#f4f4f8', '#facc15', '#9fa0b5'),
    js: COMMON_JS,
  },
  {
    id: 'tpl-portfolio',
    name: 'Lakshmi Dev Portfolio',
    category: 'Portfolio',
    tagline: 'Personal developer portfolio highlighting builds and client outcomes.',
    accent: '#eab308',
    bg: '#0a0612',
    imageUrl: GENERATED_IMAGES.avatar,
    html: buildHtml({
      brand: 'Lakshmi.dev',
      headline: 'Independent Software Engineer & Product Architect',
      sub: 'Designing fast, maintainable web platforms, ecommerce stores, and Android apps for ambitious founders.',
      cta: 'Hire Me',
      imageUrl: GENERATED_IMAGES.avatar,
      sectionTitle: 'Selected Work',
      cards: [
        { title: 'Retail Billing Suite', desc: 'Real-time GST invoicing and stock sync for 140+ stores.' },
        { title: 'Bilingual Restaurant Engine', desc: 'English & Telugu menu ordering with WhatsApp receipts.' },
        { title: 'SaaS Admin Console', desc: 'Role-based analytics workspace built on React and Firebase.' },
      ],
    }),
    css: makeTemplateCss('#0a0612', '#150e24', '#f6f3fb', '#eab308', '#aba0c2'),
    js: COMMON_JS,
  },
  {
    id: 'tpl-agency',
    name: 'Obsidian Digital Studio',
    category: 'Agency',
    tagline: 'Full-service web design and engineering agency landing page.',
    accent: '#f5c84c',
    bg: '#0b0812',
    imageUrl: GENERATED_IMAGES.agency,
    html: buildHtml({
      brand: 'Obsidian Studio',
      headline: 'We Ship Websites That Convert',
      sub: 'From brand identity and responsive engineering to technical SEO and Play Store launches.',
      cta: 'Start Project',
      imageUrl: GENERATED_IMAGES.agency,
      sectionTitle: 'Agency Retainers',
      cards: [
        { title: 'Launch Package', desc: '5-page responsive business site with SSL and SEO setup.', extra: '₹25,000' },
        { title: 'Ecommerce Pro', desc: 'Full product catalog, cart, checkout, and WhatsApp order flow.', extra: '₹55,000' },
        { title: 'Android Companion', desc: 'WebView Android Studio package ready for Play Console.', extra: '₹35,000' },
      ],
    }),
    css: makeTemplateCss('#0b0812', '#171126', '#f6f3fa', '#f5c84c', '#a99ec2'),
    js: COMMON_JS,
  },
  {
    id: 'tpl-education',
    name: 'Vidya Tech Academy',
    category: 'Education',
    tagline: 'Structured coding academy site with course tracks and enrollment.',
    accent: '#eab308',
    bg: '#090714',
    html: buildHtml({
      brand: 'Vidya Tech Academy',
      headline: 'Learn Modern Full-Stack Development',
      sub: 'Practical weekend cohorts in English and Telugu covering HTML, CSS, React, databases, and deployment.',
      cta: 'Enroll Now',
      sectionTitle: 'Popular Cohorts',
      cards: [
        { title: 'Web Foundations', desc: 'Semantic HTML5, responsive CSS grids, and JavaScript.', extra: '8 Weeks' },
        { title: 'React & Firebase', desc: 'Build dashboards, authentication, and real-time CRUD apps.', extra: '10 Weeks' },
        { title: 'Freelance Launchpad', desc: 'SEO, domain setup, SSL, and client website delivery.', extra: '4 Weeks' },
      ],
    }),
    css: makeTemplateCss('#090714', '#141029', '#f6f4fb', '#eab308', '#a6a0c4'),
    js: COMMON_JS,
  },
  {
    id: 'tpl-technology',
    name: 'Vortex Cloud Platform',
    category: 'Technology',
    tagline: 'Product launch page for software tools and developer platforms.',
    accent: '#eab308',
    bg: '#080510',
    imageUrl: GENERATED_IMAGES.heroPlatform,
    html: buildHtml({
      brand: 'Vortex Cloud',
      headline: 'Deploy Reliable Web Systems Faster',
      sub: 'Clean deployment pipelines, automated SSL checks, and structured search monitoring built for small teams.',
      cta: 'Request Demo',
      imageUrl: GENERATED_IMAGES.heroPlatform,
      sectionTitle: 'Platform Pillars',
      cards: [
        { title: 'Edge SSL Checks', desc: 'Inspect TLS expiry dates and DNS records from one console.' },
        { title: 'Structured SEO Audits', desc: 'Verify titles, viewport tags, and OpenGraph markup before launch.' },
        { title: 'Exportable Ownership', desc: 'Download clean HTML, CSS, and JS bundles anytime.' },
      ],
    }),
    css: makeTemplateCss('#080510', '#130c22', '#f7f4fc', '#eab308', '#a699be'),
    js: COMMON_JS,
  },
];

export function buildCustomWebsiteCode(opts: {
  businessName: string;
  category: string;
  description: string;
  themeBg: string;
  themeAccent: string;
  pages: string[];
  contactEmail: string;
  contactPhone: string;
  whatsapp: string;
  logoDataUrl?: string;
  productImages?: string[];
}) {
  const safeName = opts.businessName.trim() || 'My Business';
  const navLinks = (opts.pages.length ? opts.pages : ['Home', 'Services', 'About', 'Contact'])
    .slice(0, 6)
    .map((p) => `<a href="#${p.toLowerCase().replace(/[^a-z0-9]/g, '-')}">${p}</a>`)
    .join('\n    ');

  const galleryHtml =
    opts.productImages && opts.productImages.length > 0
      ? `<section id="gallery" class="section">
    <h2>Featured Showcase</h2>
    <div class="grid">
      ${opts.productImages
        .map(
          (src, idx) => `<div class="card" style="padding:12px;"><img src="${src}" alt="Item ${idx + 1}" style="width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:8px;" /></div>`
        )
        .join('\n      ')}
    </div>
  </section>`
      : '';

  const logoMarkup = opts.logoDataUrl
    ? `<img src="${opts.logoDataUrl}" alt="${safeName} logo" style="height:32px;width:auto;border-radius:6px;margin-right:10px;vertical-align:middle;" />`
    : '';

  const waLink = opts.whatsapp
    ? `https://wa.me/${opts.whatsapp.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(`Hello ${safeName}, I would like to inquire about your services.`)}`
    : '#contact';

  const html = `<header>
  <a href="#top" class="brand">${logoMarkup}${safeName}</a>
  <nav>
    ${navLinks}
  </nav>
  <a href="${waLink}" class="btn">WhatsApp Us</a>
</header>
<main id="top">
  <section class="hero">
    <div>
      <h1>${safeName}</h1>
      <p>${opts.description || `Professional ${opts.category} solutions crafted for modern customers.`}</p>
      <div style="display:flex;gap:12px;flex-wrap:wrap;">
        <a href="${waLink}" class="btn">Chat on WhatsApp</a>
        <a href="#contact" class="btn btn-outline">Contact Details</a>
      </div>
    </div>
    <div class="hero-media">
      <div style="padding:36px;text-align:center;">
        <div style="font-size:1.8rem;font-weight:700;color:var(--accent);">${opts.category}</div>
        <div style="color:var(--muted);margin-top:8px;">Mobile-first responsive design</div>
      </div>
    </div>
  </section>
  ${galleryHtml}
  <section id="services" class="section">
    <h2>What We Offer</h2>
    <p class="section-sub">Built to help ${safeName} convert visitors into loyal customers.</p>
    <div class="grid">
      <div class="card"><h3>Quality Focus</h3><p>Dependable ${opts.category.toLowerCase()} services backed by attentive support.</p></div>
      <div class="card"><h3>Fast Response</h3><p>Instant inquiries via phone (${opts.contactPhone || 'available on request'}) or WhatsApp.</p></div>
      <div class="card"><h3>Transparent Pricing</h3><p>Clear project quotes and timely delivery milestones.</p></div>
    </div>
  </section>
  <section id="contact" class="section">
    <h2>Contact ${safeName}</h2>
    <p class="section-sub">Email: ${opts.contactEmail || '—'} · Phone: ${opts.contactPhone || '—'}</p>
    <form id="contactForm" class="contact-form">
      <input name="name" placeholder="Your Name" required />
      <input name="email" type="email" placeholder="Your Email" required />
      <textarea name="message" rows="4" placeholder="Write your message..." required></textarea>
      <button type="submit" class="btn">Send Inquiry</button>
      <div id="formMessage" class="form-msg"></div>
    </form>
  </section>
</main>
<footer>
  <span>${safeName}</span>
  <span>Built with Software Developer Lakshmi</span>
</footer>`;

  const css = makeTemplateCss(opts.themeBg || '#0a0612', '#160f24', '#f7f5fb', opts.themeAccent || '#eab308', '#a99ec2');
  return { html, css, js: COMMON_JS };
}
