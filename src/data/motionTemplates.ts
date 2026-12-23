export type MotionTemplateCategory =
  | 'Landing Page Templates'
  | 'Free Website Templates'
  | 'AI Ready Templates'
  | '3D Website Templates'
  | 'Website Sections'
  | 'AI App Prompts'
  | 'Business Websites'
  | 'E-commerce Websites'
  | 'Restaurant Websites'
  | 'Portfolio Websites';

export const MOTION_TEMPLATE_CATEGORIES: MotionTemplateCategory[] = [
  'Landing Page Templates',
  'Free Website Templates',
  'AI Ready Templates',
  '3D Website Templates',
  'Website Sections',
  'AI App Prompts',
  'Business Websites',
  'E-commerce Websites',
  'Restaurant Websites',
  'Portfolio Websites',
];

export interface MotionTemplate {
  id: string;
  name: string;
  category: MotionTemplateCategory;
  description: string;
  isFree: true;
  popular: boolean;
  latest: boolean;
  accentHex: string;
  bgHex: string;
  pages: string[];
  defaultBusinessHint: string;
  seoKeywords: string;
  html: string;
  css: string;
  js: string;
}

const SHARED_NAV_JS = `
document.querySelectorAll('a[href^="#"]').forEach(function(link) {
  link.addEventListener('click', function(e) {
    var id = link.getAttribute('href');
    if (id && id.length > 1) {
      var target = document.querySelector(id);
      if (target) {
        e.preventDefault();
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        var nav = document.querySelector('.nav-links');
        if (nav) nav.classList.remove('open');
      }
    }
  });
});
var menuBtn = document.querySelector('.menu-toggle');
var navLinks = document.querySelector('.nav-links');
if (menuBtn && navLinks) {
  menuBtn.addEventListener('click', function() {
    navLinks.classList.toggle('open');
  });
}
document.querySelectorAll('form[data-contact-form]').forEach(function(form) {
  form.addEventListener('submit', function(e) {
    e.preventDefault();
    var msg = form.querySelector('.form-feedback');
    if (msg) {
      msg.textContent = 'Thank you! Your inquiry has been recorded locally for this demo preview.';
      msg.style.display = 'block';
    }
    form.reset();
  });
});
document.querySelectorAll('[data-tilt]').forEach(function(card) {
  card.addEventListener('mousemove', function(e) {
    var r = card.getBoundingClientRect();
    var x = (e.clientX - r.left) / r.width - 0.5;
    var y = (e.clientY - r.top) / r.height - 0.5;
    card.style.transform = 'perspective(900px) rotateY(' + (x * 8) + 'deg) rotateX(' + (-y * 8) + 'deg) translateY(-4px)';
  });
  card.addEventListener('mouseleave', function() {
    card.style.transform = 'perspective(900px) rotateY(0deg) rotateX(0deg) translateY(0)';
  });
});
`;

export const MOTION_TEMPLATES: MotionTemplate[] = [
  {
    id: 'aurum-saas-launch',
    name: 'Aurum Launch Landing',
    category: 'Landing Page Templates',
    description: 'High-contrast editorial SaaS launch page with 3D tilted hero dashboard card, smooth sections, and WhatsApp lead capture.',
    isFree: true,
    popular: true,
    latest: true,
    accentHex: '#f5b942',
    bgHex: '#0b0814',
    pages: ['Home', 'Features', 'Process', 'Contact'],
    defaultBusinessHint: 'Modern digital platform or product launch',
    seoKeywords: 'landing page, product launch, business website, responsive design',
    html: `<header class="site-header">
  <div class="wrap nav-row">
    <a class="brand" href="#home">AURUM<span>.</span></a>
    <button class="menu-toggle" type="button" aria-label="Toggle Menu">&#9776;</button>
    <nav class="nav-links">
      <a href="#features">Features</a>
      <a href="#process">Process</a>
      <a href="#contact">Contact</a>
      <a class="cta-sm" href="https://wa.me/919999999999">WhatsApp</a>
    </nav>
  </div>
</header>
<main id="home">
  <section class="hero wrap">
    <div class="hero-copy">
      <p class="eyebrow">Built for modern growth</p>
      <h1>Turn visitors into loyal customers automatically.</h1>
      <p class="lead">Fast, mobile-ready pages engineered with clear storytelling, crisp motion, and direct WhatsApp inquiries.</p>
      <div class="hero-actions">
        <a class="btn-primary" href="#contact">Start Free Inquiry</a>
        <a class="btn-ghost" href="#features">Explore Features</a>
      </div>
      <div class="metrics">
        <div><strong>99.4%</strong><span>Mobile score</span></div>
        <div><strong>3.2×</strong><span>Faster inquiries</span></div>
        <div><strong>24/7</strong><span>WhatsApp ready</span></div>
      </div>
    </div>
    <div class="hero-stage" data-tilt>
      <div class="stage-top">
        <span class="dot"></span><span class="dot"></span><span class="dot"></span>
        <span class="stage-label">Live Conversion Board</span>
      </div>
      <div class="stage-metric">
        <span>Monthly Inquiries</span>
        <strong>+148%</strong>
      </div>
      <div class="stage-bars">
        <i style="height:42%"></i><i style="height:64%"></i><i style="height:55%"></i>
        <i style="height:82%"></i><i style="height:74%"></i><i style="height:96%"></i>
      </div>
      <p class="stage-note">Responsive across Android, tablet, and desktop.</p>
    </div>
  </section>
  <section id="features" class="section wrap">
    <h2>Everything required to launch with confidence</h2>
    <div class="grid-3">
      <article class="card" data-tilt><h3>Speed First</h3><p>Lightweight HTML5 and CSS3 load instantly even on mobile networks.</p></article>
      <article class="card" data-tilt><h3>Clear Conversion</h3><p>Focused headlines, proof numbers, and direct WhatsApp contact actions.</p></article>
      <article class="card" data-tilt><h3>SEO Ready</h3><p>Semantic headings, structured sections, and clean metadata baked in.</p></article>
    </div>
  </section>
  <section id="process" class="section wrap">
    <h2>How we deliver your results</h2>
    <div class="steps">
      <div><b>01</b><h3>Discovery</h3><p>Define audience, services, and key conversion goal.</p></div>
      <div><b>02</b><h3>Design &amp; Motion</h3><p>Craft a responsive layout with smooth depth transitions.</p></div>
      <div><b>03</b><h3>Launch &amp; Grow</h3><p>Deploy online with contact forms and WhatsApp links ready.</p></div>
    </div>
  </section>
  <section id="contact" class="section wrap contact-box">
    <div>
      <h2>Ready to grow your brand?</h2>
      <p>Send a quick message or reach out directly on WhatsApp for immediate support.</p>
      <a class="btn-primary" href="https://wa.me/919999999999">Chat on WhatsApp</a>
    </div>
    <form data-contact-form class="contact-form">
      <input type="text" placeholder="Your Name" required />
      <input type="tel" placeholder="Phone / WhatsApp Number" required />
      <textarea rows="3" placeholder="Tell us what you need..." required></textarea>
      <button type="submit" class="btn-primary">Send Message</button>
      <p class="form-feedback" style="display:none"></p>
    </form>
  </section>
</main>
<footer class="footer wrap"><span>&copy; 2026 Aurum Launch</span><span>Fast · Responsive · SEO Ready</span></footer>`,
    css: `:root{--bg:#0b0814;--surface:#141022;--border:rgba(255,255,255,.1);--text:#f8f5ff;--muted:#b9aecf;--accent:#f5b942;--accent-ink:#140e02}
*{box-sizing:border-box;margin:0;padding:0}
html{scroll-behavior:smooth}
body{background:radial-gradient(circle at 80% 0%,rgba(245,185,66,.12),transparent 42%),var(--bg);color:var(--text);font-family:'Segoe UI',system-ui,sans-serif;line-height:1.6}
.wrap{width:min(1120px,92%);margin:0 auto}
.site-header{position:sticky;top:0;z-index:20;background:rgba(11,8,20,.88);backdrop-filter:blur(10px);border-bottom:1px solid var(--border)}
.nav-row{display:flex;align-items:center;justify-content:space-between;padding:16px 0;gap:16px}
.brand{font-weight:800;font-size:1.25rem;color:var(--text);text-decoration:none;letter-spacing:.04em}.brand span{color:var(--accent)}
.nav-links{display:flex;align-items:center;gap:22px}.nav-links a{color:var(--muted);text-decoration:none;font-size:.92rem;font-weight:500}.nav-links a:hover{color:var(--text)}
.cta-sm{padding:8px 14px;border-radius:8px;background:var(--accent);color:var(--accent-ink)!important;font-weight:700!important}
.menu-toggle{display:none;background:none;border:1px solid var(--border);color:var(--text);padding:6px 10px;border-radius:8px;font-size:1.1rem}
.hero{display:grid;grid-template-columns:1.15fr .85fr;gap:40px;align-items:center;padding:72px 0 56px}
.eyebrow{color:var(--accent);font-size:.82rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;margin-bottom:12px}
h1{font-size:clamp(2.1rem,4.6vw,3.6rem);line-height:1.08;letter-spacing:-.02em;margin-bottom:16px}
.lead{color:var(--muted);font-size:1.05rem;max-width:54ch;margin-bottom:24px}
.hero-actions{display:flex;flex-wrap:wrap;gap:12px;margin-bottom:32px}
.btn-primary{display:inline-flex;align-items:center;justify-content:center;padding:12px 22px;border-radius:10px;background:var(--accent);color:var(--accent-ink);font-weight:700;text-decoration:none;border:none;cursor:pointer}
.btn-ghost{display:inline-flex;align-items:center;justify-content:center;padding:12px 22px;border-radius:10px;border:1px solid var(--border);color:var(--text);text-decoration:none;font-weight:600}
.metrics{display:flex;gap:28px;flex-wrap:wrap;padding-top:18px;border-top:1px solid var(--border)}.metrics strong{display:block;font-size:1.35rem;color:var(--accent)}.metrics span{font-size:.82rem;color:var(--muted)}
.hero-stage{background:linear-gradient(155deg,#1d1633,#0f0b1c);border:1px solid rgba(245,185,66,.35);border-radius:18px;padding:22px;transition:transform .25s ease;box-shadow:0 28px 60px rgba(0,0,0,.45)}
.stage-top{display:flex;align-items:center;gap:6px;margin-bottom:22px}.dot{width:8px;height:8px;border-radius:50%;background:rgba(255,255,255,.25)}.stage-label{margin-left:auto;font-size:.78rem;color:var(--muted)}
.stage-metric span{font-size:.8rem;color:var(--muted)}.stage-metric strong{display:block;font-size:2.4rem;color:var(--accent)}
.stage-bars{display:flex;align-items:flex-end;gap:10px;height:120px;margin:20px 0 14px}.stage-bars i{flex:1;display:block;border-radius:6px 6px 2px 2px;background:linear-gradient(180deg,#f5b942,#7c3aed)}
.stage-note{font-size:.82rem;color:var(--muted)}
.section{padding:54px 0}h2{font-size:clamp(1.6rem,3vw,2.25rem);margin-bottom:24px;letter-spacing:-.01em}
.grid-3{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}
.card{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:22px;transition:transform .25s ease}
.card h3{margin-bottom:8px;color:var(--accent)}.card p{color:var(--muted);font-size:.94rem}
.steps{display:grid;grid-template-columns:repeat(3,1fr);gap:24px}.steps b{color:var(--accent);font-size:1.4rem;display:block;margin-bottom:6px}.steps p{color:var(--muted);font-size:.94rem}
.contact-box{display:grid;grid-template-columns:1fr 1fr;gap:32px;background:var(--surface);border:1px solid var(--border);border-radius:18px;padding:32px;margin:24px auto}
.contact-box p{color:var(--muted);margin:10px 0 18px}
.contact-form{display:grid;gap:12px}.contact-form input,.contact-form textarea{width:100%;padding:12px 14px;border-radius:10px;border:1px solid var(--border);background:#0c0916;color:var(--text);font:inherit}
.form-feedback{color:#4ade80;font-size:.86rem}
.footer{display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px;padding:28px 0 42px;border-top:1px solid var(--border);color:var(--muted);font-size:.84rem}
@media(max-width:860px){.hero,.grid-3,.steps,.contact-box{grid-template-columns:1fr}.menu-toggle{display:block}.nav-links{display:none;position:absolute;top:100%;left:0;right:0;flex-direction:column;background:var(--bg);padding:16px 4%;border-bottom:1px solid var(--border)}.nav-links.open{display:flex}}`,
    js: SHARED_NAV_JS,
  },
  {
    id: 'canvas-free-studio',
    name: 'CleanFree Studio Site',
    category: 'Free Website Templates',
    description: 'Crisp minimalist multi-section website template crafted for local businesses, clinics, coaching centers, and startups.',
    isFree: true,
    popular: true,
    latest: false,
    accentHex: '#0f766e',
    bgHex: '#f8fafc',
    pages: ['Home', 'Services', 'About', 'Contact'],
    defaultBusinessHint: 'Clinic, studio, academy, or local service provider',
    seoKeywords: 'free website template, clean business site, local service website',
    html: `<header class="site-header">
  <div class="wrap nav-row">
    <a class="brand" href="#home">CleanFree</a>
    <button class="menu-toggle" type="button" aria-label="Toggle Menu">&#9776;</button>
    <nav class="nav-links">
      <a href="#services">Services</a>
      <a href="#about">About</a>
      <a href="#contact">Contact</a>
    </nav>
  </div>
</header>
<main id="home">
  <section class="hero wrap">
    <p class="eyebrow">Trusted local partner</p>
    <h1>Simple, reliable services built around your goals.</h1>
    <p class="lead">Transparent pricing, fast turnaround, and friendly support tailored for modern families and growing companies.</p>
    <div class="hero-actions">
      <a class="btn-primary" href="#contact">Book Consultation</a>
      <a class="btn-ghost" href="https://wa.me/919999999999">WhatsApp Us</a>
    </div>
  </section>
  <section id="services" class="section wrap">
    <h2>Core Services</h2>
    <div class="grid-3">
      <article class="card"><h3>01. Advisory</h3><p>Clear guidance to help you pick the right plan without hidden fees.</p></article>
      <article class="card"><h3>02. Implementation</h3><p>End-to-end delivery handled with clean communication and milestones.</p></article>
      <article class="card"><h3>03. Ongoing Care</h3><p>Responsive post-launch updates via phone, email, and WhatsApp.</p></article>
    </div>
  </section>
  <section id="about" class="section wrap about-strip">
    <div>
      <h2>Why clients stay with us</h2>
      <p>We combine practical industry expertise with honest timelines and measurable results.</p>
    </div>
    <div class="stat-grid">
      <div><strong>500+</strong><span>Projects delivered</span></div>
      <div><strong>4.9/5</strong><span>Client rating</span></div>
    </div>
  </section>
  <section id="contact" class="section wrap">
    <h2>Get in Touch</h2>
    <form data-contact-form class="contact-form">
      <input type="text" placeholder="Full Name" required />
      <input type="email" placeholder="Email Address" required />
      <textarea rows="3" placeholder="How can we help?" required></textarea>
      <button type="submit" class="btn-primary">Submit Request</button>
      <p class="form-feedback" style="display:none"></p>
    </form>
  </section>
</main>
<footer class="footer wrap"><span>&copy; 2026 CleanFree Studio</span><span>Call · Email · WhatsApp</span></footer>`,
    css: `:root{--bg:#f8fafc;--surface:#ffffff;--border:#e2e8f0;--text:#0f172a;--muted:#475569;--accent:#0f766e}
*{box-sizing:border-box;margin:0;padding:0}
html{scroll-behavior:smooth}
body{background:var(--bg);color:var(--text);font-family:'Segoe UI',system-ui,sans-serif;line-height:1.65}
.wrap{width:min(1080px,92%);margin:0 auto}
.site-header{background:var(--surface);border-bottom:1px solid var(--border);position:sticky;top:0;z-index:20}
.nav-row{display:flex;justify-content:space-between;align-items:center;padding:16px 0}
.brand{font-weight:800;font-size:1.2rem;color:var(--accent);text-decoration:none}
.nav-links{display:flex;gap:22px}.nav-links a{color:var(--muted);text-decoration:none;font-weight:500}.nav-links a:hover{color:var(--accent)}
.menu-toggle{display:none;background:none;border:1px solid var(--border);padding:6px 10px;border-radius:8px;color:var(--text)}
.hero{padding:76px 0 56px;max-width:760px}
.eyebrow{color:var(--accent);font-weight:700;font-size:.82rem;letter-spacing:.08em;text-transform:uppercase;margin-bottom:10px}
h1{font-size:clamp(2rem,4.5vw,3.3rem);line-height:1.12;margin-bottom:16px}
.lead{color:var(--muted);font-size:1.05rem;margin-bottom:26px}
.hero-actions{display:flex;flex-wrap:wrap;gap:12px}
.btn-primary{padding:12px 22px;border-radius:8px;background:var(--accent);color:#fff;font-weight:700;text-decoration:none;border:none;cursor:pointer}
.btn-ghost{padding:12px 22px;border-radius:8px;border:1px solid var(--border);background:var(--surface);color:var(--text);font-weight:600;text-decoration:none}
.section{padding:48px 0}h2{font-size:1.75rem;margin-bottom:20px}
.grid-3{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}
.card{background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:24px}.card h3{color:var(--accent);margin-bottom:8px}.card p{color:var(--muted);font-size:.94rem}
.about-strip{display:grid;grid-template-columns:1.2fr .8fr;gap:28px;align-items:center;border-top:1px solid var(--border);border-bottom:1px solid var(--border)}
.stat-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}.stat-grid strong{display:block;font-size:1.8rem;color:var(--accent)}.stat-grid span{font-size:.85rem;color:var(--muted)}
.contact-form{max-width:560px;display:grid;gap:12px}.contact-form input,.contact-form textarea{padding:12px 14px;border-radius:8px;border:1px solid var(--border);background:var(--surface);font:inherit}
.form-feedback{color:#15803d;font-size:.9rem}
.footer{display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;padding:28px 0 40px;color:var(--muted);font-size:.85rem;border-top:1px solid var(--border)}
@media(max-width:820px){.grid-3,.about-strip{grid-template-columns:1fr}.menu-toggle{display:block}.nav-links{display:none;position:absolute;top:100%;left:0;right:0;flex-direction:column;background:var(--surface);padding:16px 4%;border-bottom:1px solid var(--border)}.nav-links.open{display:flex}}`,
    js: SHARED_NAV_JS,
  },
  {
    id: 'synapse-ai-ready',
    name: 'NeuralAI Product Site',
    category: 'AI Ready Templates',
    description: 'Futuristic dark-violet AI automation & SaaS platform layout with glowing workflow cards and instant demo booking.',
    isFree: true,
    popular: true,
    latest: true,
    accentHex: '#a78bfa',
    bgHex: '#090714',
    pages: ['Home', 'Capabilities', 'Pricing', 'Contact'],
    defaultBusinessHint: 'AI startup, automation agency, or software tool',
    seoKeywords: 'ai website template, automation platform, software startup site',
    html: `<header class="site-header">
  <div class="wrap nav-row">
    <a class="brand" href="#home">NEURAL<span>FLOW</span></a>
    <button class="menu-toggle" type="button" aria-label="Toggle Menu">&#9776;</button>
    <nav class="nav-links">
      <a href="#capabilities">Capabilities</a>
      <a href="#workflow">Workflow</a>
      <a href="#contact">Book Demo</a>
    </nav>
  </div>
</header>
<main id="home">
  <section class="hero wrap">
    <p class="eyebrow">AI Automation Platform</p>
    <h1>Automate complex work in seconds.</h1>
    <p class="lead">Deploy intelligent workflows for customer support, lead qualification, content generation, and analytics inside one workspace.</p>
    <div class="hero-actions">
      <a class="btn-primary" href="#contact">Request Live Demo</a>
      <a class="btn-ghost" href="#capabilities">See Capabilities</a>
    </div>
  </section>
  <section id="capabilities" class="section wrap">
    <div class="grid-3">
      <article class="card" data-tilt><h3>Smart Replies</h3><p>Draft accurate customer responses instantly across email and WhatsApp.</p></article>
      <article class="card" data-tilt><h3>Workflow Routing</h3><p>Automatically classify requests and assign them to the right team member.</p></article>
      <article class="card" data-tilt><h3>Live Insights</h3><p>Monitor outcomes, response speed, and conversion lift in real time.</p></article>
    </div>
  </section>
  <section id="workflow" class="section wrap flow-box">
    <h2>One Connected Pipeline</h2>
    <div class="flow-row">
      <span>1. Capture Inquiry</span><span>&rarr;</span><span>2. AI Draft &amp; Qualify</span><span>&rarr;</span><span>3. Customer Approved</span>
    </div>
  </section>
  <section id="contact" class="section wrap">
    <h2>Schedule a Walkthrough</h2>
    <form data-contact-form class="contact-form">
      <input type="text" placeholder="Your Name" required />
      <input type="email" placeholder="Work Email" required />
      <textarea rows="3" placeholder="What workflow do you want to automate?" required></textarea>
      <button type="submit" class="btn-primary">Book Demo</button>
      <p class="form-feedback" style="display:none"></p>
    </form>
  </section>
</main>
<footer class="footer wrap"><span>&copy; 2026 NeuralFlow AI</span><span>Automation · Speed · Clarity</span></footer>`,
    css: `:root{--bg:#090714;--surface:#130f26;--border:rgba(167,139,250,.22);--text:#f5f3ff;--muted:#b8aed8;--accent:#a78bfa}
*{box-sizing:border-box;margin:0;padding:0}html{scroll-behavior:smooth}
body{background:radial-gradient(circle at 20% 10%,rgba(124,58,237,.22),transparent 45%),radial-gradient(circle at 85% 30%,rgba(56,189,248,.12),transparent 40%),var(--bg);color:var(--text);font-family:'Segoe UI',system-ui,sans-serif;line-height:1.6}
.wrap{width:min(1100px,92%);margin:0 auto}
.site-header{position:sticky;top:0;z-index:20;background:rgba(9,7,20,.88);backdrop-filter:blur(10px);border-bottom:1px solid var(--border)}
.nav-row{display:flex;justify-content:space-between;align-items:center;padding:16px 0}
.brand{font-weight:800;letter-spacing:.08em;color:var(--text);text-decoration:none}.brand span{color:var(--accent)}
.nav-links{display:flex;gap:22px}.nav-links a{color:var(--muted);text-decoration:none;font-size:.92rem}.nav-links a:hover{color:var(--accent)}
.menu-toggle{display:none;background:none;border:1px solid var(--border);color:var(--text);padding:6px 10px;border-radius:8px}
.hero{padding:86px 0 60px;text-align:center;max-width:780px}
.eyebrow{color:var(--accent);font-weight:700;font-size:.82rem;letter-spacing:.1em;text-transform:uppercase;margin-bottom:12px}
h1{font-size:clamp(2.2rem,5vw,3.8rem);line-height:1.06;margin-bottom:18px}
.lead{color:var(--muted);font-size:1.08rem;margin:0 auto 28px;max-width:58ch}
.hero-actions{display:flex;justify-content:center;flex-wrap:wrap;gap:12px}
.btn-primary{padding:12px 24px;border-radius:10px;background:linear-gradient(135deg,#7c3aed,#a78bfa);color:#0a0616;font-weight:700;text-decoration:none;border:none;cursor:pointer}
.btn-ghost{padding:12px 24px;border-radius:10px;border:1px solid var(--border);color:var(--text);text-decoration:none;font-weight:600}
.section{padding:48px 0}h2{font-size:1.8rem;margin-bottom:20px;text-align:center}
.grid-3{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}
.card{background:var(--surface);border:1px solid var(--border);border-radius:16px;padding:24px;transition:transform .25s ease}
.card h3{color:var(--accent);margin-bottom:8px}.card p{color:var(--muted);font-size:.94rem}
.flow-box{background:var(--surface);border:1px solid var(--border);border-radius:16px;padding:30px;text-align:center}
.flow-row{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:14px;font-weight:600;color:var(--text)}
.contact-form{max-width:520px;margin:0 auto;display:grid;gap:12px}.contact-form input,.contact-form textarea{padding:12px 14px;border-radius:10px;border:1px solid var(--border);background:#0c091a;color:var(--text);font:inherit}
.form-feedback{color:#4ade80;text-align:center;font-size:.88rem}
.footer{display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;padding:28px 0 42px;color:var(--muted);font-size:.84rem;border-top:1px solid var(--border)}
@media(max-width:820px){.grid-3{grid-template-columns:1fr}.menu-toggle{display:block}.nav-links{display:none;position:absolute;top:100%;left:0;right:0;flex-direction:column;background:var(--bg);padding:16px 4%;border-bottom:1px solid var(--border)}.nav-links.open{display:flex}}`,
    js: SHARED_NAV_JS,
  },
  {
    id: 'prism-3d-showcase',
    name: 'Prism 3D Motion Site',
    category: '3D Website Templates',
    description: 'Interactive 3D CSS rotating geometric cube hero with depth perspective cards, parallax hover, and crisp dark studio styling.',
    isFree: true,
    popular: true,
    latest: true,
    accentHex: '#38bdf8',
    bgHex: '#060913',
    pages: ['Home', 'Showcase', 'Specs', 'Contact'],
    defaultBusinessHint: 'Tech brand, creative studio, architecture, or product reveal',
    seoKeywords: '3d website template, animated landing page, interactive css 3d',
    html: `<header class="site-header">
  <div class="wrap nav-row">
    <a class="brand" href="#home">PRISM 3D</a>
    <button class="menu-toggle" type="button" aria-label="Toggle Menu">&#9776;</button>
    <nav class="nav-links">
      <a href="#showcase">Showcase</a>
      <a href="#contact">Contact</a>
    </nav>
  </div>
</header>
<main id="home">
  <section class="hero wrap">
    <div class="hero-copy">
      <p class="eyebrow">Interactive Spatial Web</p>
      <h1>Web experiences built with real 3D motion.</h1>
      <p class="lead">Smooth hardware-accelerated 3D geometry, interactive perspective tilt cards, and instant loading with zero heavy downloads.</p>
      <a class="btn-primary" href="#showcase">Explore 3D Showcase</a>
    </div>
    <div class="scene" aria-hidden="true">
      <div class="cube">
        <div class="face f1">3D</div><div class="face f2">UI</div>
        <div class="face f3">FX</div><div class="face f4">WEB</div>
        <div class="face f5">GO</div><div class="face f6">PRO</div>
      </div>
    </div>
  </section>
  <section id="showcase" class="section wrap">
    <h2>Interactive Depth Cards</h2>
    <div class="grid-3">
      <article class="card" data-tilt><h3>Spatial Hero</h3><p>Smooth CSS 3D rotation that runs at 60fps on Android and desktop browsers.</p></article>
      <article class="card" data-tilt><h3>Touch Tilt</h3><p>Responsive hover depth transforms create premium visual polish.</p></article>
      <article class="card" data-tilt><h3>Zero Lag</h3><p>Pure CSS transforms — no heavy WebGL assets slowing down customers.</p></article>
    </div>
  </section>
  <section id="contact" class="section wrap">
    <h2>Launch Your 3D Website</h2>
    <form data-contact-form class="contact-form">
      <input type="text" placeholder="Your Name" required />
      <input type="tel" placeholder="WhatsApp Number" required />
      <button type="submit" class="btn-primary">Start Project</button>
      <p class="form-feedback" style="display:none"></p>
    </form>
  </section>
</main>
<footer class="footer wrap"><span>&copy; 2026 Prism 3D Studio</span><span>CSS 3D · Smooth Scroll · Mobile Ready</span></footer>`,
    css: `:root{--bg:#060913;--surface:#0e1526;--border:rgba(56,189,248,.25);--text:#f0f9ff;--muted:#9fb7cf;--accent:#38bdf8}
*{box-sizing:border-box;margin:0;padding:0}html{scroll-behavior:smooth}
body{background:radial-gradient(circle at 75% 25%,rgba(56,189,248,.16),transparent 42%),var(--bg);color:var(--text);font-family:'Segoe UI',system-ui,sans-serif;line-height:1.6}
.wrap{width:min(1100px,92%);margin:0 auto}
.site-header{position:sticky;top:0;z-index:20;background:rgba(6,9,19,.88);backdrop-filter:blur(10px);border-bottom:1px solid var(--border)}
.nav-row{display:flex;justify-content:space-between;align-items:center;padding:16px 0}
.brand{font-weight:800;letter-spacing:.1em;color:var(--accent);text-decoration:none}
.nav-links{display:flex;gap:22px}.nav-links a{color:var(--muted);text-decoration:none}.nav-links a:hover{color:var(--text)}
.menu-toggle{display:none;background:none;border:1px solid var(--border);color:var(--text);padding:6px 10px;border-radius:8px}
.hero{display:grid;grid-template-columns:1.1fr .9fr;gap:36px;align-items:center;padding:74px 0}
.eyebrow{color:var(--accent);font-size:.82rem;font-weight:700;text-transform:uppercase;letter-spacing:.1em;margin-bottom:10px}
h1{font-size:clamp(2.1rem,4.5vw,3.5rem);line-height:1.08;margin-bottom:16px}
.lead{color:var(--muted);margin-bottom:24px;max-width:52ch}
.btn-primary{display:inline-block;padding:12px 24px;border-radius:10px;background:var(--accent);color:#04111c;font-weight:700;text-decoration:none;border:none;cursor:pointer}
.scene{height:240px;display:flex;align-items:center;justify-content:center;perspective:700px}
.cube{width:130px;height:130px;position:relative;transform-style:preserve-3d;animation:spin3d 12s linear infinite}
.face{position:absolute;width:130px;height:130px;border:2px solid var(--accent);background:rgba(56,189,248,.12);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:1.3rem;letter-spacing:.08em;color:#e0f2fe;backdrop-filter:blur(4px)}
.f1{transform:translateZ(65px)}.f2{transform:rotateY(90deg) translateZ(65px)}.f3{transform:rotateY(180deg) translateZ(65px)}.f4{transform:rotateY(-90deg) translateZ(65px)}.f5{transform:rotateX(90deg) translateZ(65px)}.f6{transform:rotateX(-90deg) translateZ(65px)}
@keyframes spin3d{from{transform:rotateX(18deg) rotateY(0deg)}to{transform:rotateX(378deg) rotateY(360deg)}}
.section{padding:48px 0}h2{font-size:1.8rem;margin-bottom:20px}
.grid-3{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}
.card{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:24px;transition:transform .25s ease}.card h3{color:var(--accent);margin-bottom:8px}.card p{color:var(--muted);font-size:.94rem}
.contact-form{max-width:480px;display:grid;gap:12px}.contact-form input{padding:12px 14px;border-radius:10px;border:1px solid var(--border);background:var(--surface);color:var(--text);font:inherit}
.form-feedback{color:#4ade80;font-size:.88rem}
.footer{display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;padding:26px 0 40px;color:var(--muted);font-size:.84rem;border-top:1px solid var(--border)}
@media(max-width:820px){.hero,.grid-3{grid-template-columns:1fr}.menu-toggle{display:block}.nav-links{display:none;position:absolute;top:100%;left:0;right:0;flex-direction:column;background:var(--bg);padding:16px 4%;border-bottom:1px solid var(--border)}.nav-links.open{display:flex}}`,
    js: SHARED_NAV_JS,
  },
  {
    id: 'modular-sections-kit',
    name: 'Essential Sections Kit',
    category: 'Website Sections',
    description: 'Reusable hero, trust KPI strip, feature grid, testimonial block, FAQ accordion, and CTA footer built in clean HTML/CSS/JS.',
    isFree: true,
    popular: false,
    latest: true,
    accentHex: '#f97316',
    bgHex: '#120d0b',
    pages: ['Hero', 'Features', 'FAQ', 'CTA'],
    defaultBusinessHint: 'Service business adding reusable marketing sections',
    seoKeywords: 'website sections, faq accordion, testimonial block, cta banner',
    html: `<main>
  <section class="hero wrap">
    <p class="eyebrow">Reusable Blocks</p>
    <h1>High-converting website sections ready to drop in.</h1>
    <p class="lead">Clean accordion FAQ, proof metrics, feature highlights, and bold call-to-action banners with working vanilla JavaScript.</p>
    <a class="btn-primary" href="#faq">Try Interactive FAQ</a>
  </section>
  <section class="kpi wrap">
    <div><strong>10+</strong><span>Ready blocks</span></div>
    <div><strong>100%</strong><span>Mobile fluid</span></div>
    <div><strong>0 KB</strong><span>External bloat</span></div>
  </section>
  <section id="faq" class="section wrap">
    <h2>Frequently Asked Questions</h2>
    <div class="accordion">
      <button type="button" class="acc-q">Can I customize colors and business text automatically?</button>
      <div class="acc-a">Yes. Enter your business name and description inside the studio and click Generate Website.</div>
      <button type="button" class="acc-q">Does the downloaded HTML work without extra setup?</button>
      <div class="acc-a">Yes. All CSS and JS are bundled cleanly so index.html opens on any device or hosting provider.</div>
    </div>
  </section>
  <section class="cta-banner wrap">
    <h2>Ready to publish your site?</h2>
    <a class="btn-primary" href="https://wa.me/919999999999">Contact on WhatsApp</a>
  </section>
</main>`,
    css: `:root{--bg:#120d0b;--surface:#1e1511;--border:rgba(249,115,22,.28);--text:#fff7ed;--muted:#d6bcae;--accent:#f97316}
*{box-sizing:border-box;margin:0;padding:0}html{scroll-behavior:smooth}
body{background:var(--bg);color:var(--text);font-family:'Segoe UI',system-ui,sans-serif;line-height:1.6}
.wrap{width:min(980px,92%);margin:0 auto}
.hero{padding:68px 0 42px;text-align:center}.eyebrow{color:var(--accent);font-weight:700;font-size:.82rem;text-transform:uppercase;letter-spacing:.1em;margin-bottom:10px}
h1{font-size:clamp(2rem,4.4vw,3.2rem);line-height:1.1;margin-bottom:14px}.lead{color:var(--muted);max-width:56ch;margin:0 auto 24px}
.btn-primary{display:inline-block;padding:12px 24px;border-radius:10px;background:var(--accent);color:#1a0c04;font-weight:700;text-decoration:none}
.kpi{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;padding:24px;background:var(--surface);border:1px solid var(--border);border-radius:14px;text-align:center}
.kpi strong{display:block;font-size:1.7rem;color:var(--accent)}.kpi span{font-size:.84rem;color:var(--muted)}
.section{padding:48px 0}h2{font-size:1.75rem;margin-bottom:18px}
.accordion{display:grid;gap:10px}
.acc-q{width:100%;text-align:left;padding:16px;border-radius:10px;border:1px solid var(--border);background:var(--surface);color:var(--text);font-weight:600;cursor:pointer}
.acc-a{display:none;padding:12px 16px;color:var(--muted);background:rgba(255,255,255,.03);border-radius:8px}.acc-a.open{display:block}
.cta-banner{text-align:center;background:linear-gradient(135deg,#2a160c,#1a0e09);border:1px solid var(--border);border-radius:16px;padding:38px 20px;margin:16px auto 48px}
@media(max-width:640px){.kpi{grid-template-columns:1fr}}`,
    js: `document.querySelectorAll('.acc-q').forEach(function(btn){btn.addEventListener('click',function(){var ans=btn.nextElementSibling;if(ans)ans.classList.toggle('open');});});${SHARED_NAV_JS}`,
  },
  {
    id: 'prompt-app-launchpad',
    name: 'AI Prompt Showcase App',
    category: 'AI App Prompts',
    description: 'Interactive prompt-driven app landing & workflow showcase with copyable structured prompt cards and mobile-first UX.',
    isFree: true,
    popular: false,
    latest: true,
    accentHex: '#22c55e',
    bgHex: '#07120d',
    pages: ['Home', 'Library', 'Contact'],
    defaultBusinessHint: 'AI creator hub, prompt kit seller, or SaaS builder',
    seoKeywords: 'ai app prompts, prompt library website, ai tool showcase',
    html: `<header class="site-header wrap"><a class="brand" href="#home">PromptCraft</a><a class="btn-primary" href="#library">Browse Kits</a></header>
<main id="home">
  <section class="hero wrap">
    <p class="eyebrow">AI Ready Blueprint</p>
    <h1>Launch an AI tool or prompt hub in minutes.</h1>
    <p class="lead">Showcase ready-to-run workflows, collect customer signups, and deliver instant digital access with clear structure.</p>
  </section>
  <section id="library" class="section wrap">
    <div class="grid-3">
      <article class="card"><h3>Website Copy Kit</h3><p>Headlines, value props, and FAQs tailored to local Indian and global brands.</p></article>
      <article class="card"><h3>WhatsApp Sales Kit</h3><p>Follow-up replies, quote summaries, and delivery handover scripts.</p></article>
      <article class="card"><h3>SEO Meta Blueprint</h3><p>Titles, descriptions, keywords, and JSON-LD schema ready for Google.</p></article>
    </div>
  </section>
  <section class="section wrap">
    <form data-contact-form class="contact-form">
      <input type="email" placeholder="Enter email for updates" required />
      <button type="submit" class="btn-primary">Join Free Access</button>
      <p class="form-feedback" style="display:none"></p>
    </form>
  </section>
</main>`,
    css: `:root{--bg:#07120d;--surface:#0e2118;--border:rgba(34,197,94,.26);--text:#ecfdf5;--muted:#9ec9b2;--accent:#22c55e}
*{box-sizing:border-box;margin:0;padding:0}html{scroll-behavior:smooth}
body{background:var(--bg);color:var(--text);font-family:'Segoe UI',system-ui,sans-serif;line-height:1.6}
.wrap{width:min(1040px,92%);margin:0 auto}
.site-header{display:flex;justify-content:space-between;align-items:center;padding:20px 0;border-bottom:1px solid var(--border)}
.brand{font-weight:800;font-size:1.2rem;color:var(--accent);text-decoration:none}
.hero{padding:64px 0 36px;max-width:720px}.eyebrow{color:var(--accent);font-size:.82rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;margin-bottom:10px}
h1{font-size:clamp(2rem,4.4vw,3.3rem);line-height:1.1;margin-bottom:14px}.lead{color:var(--muted)}
.btn-primary{display:inline-block;padding:10px 20px;border-radius:9px;background:var(--accent);color:#041a0d;font-weight:700;text-decoration:none;border:none;cursor:pointer}
.section{padding:36px 0}.grid-3{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
.card{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:22px}.card h3{color:var(--accent);margin-bottom:8px}.card p{color:var(--muted);font-size:.93rem}
.contact-form{display:flex;flex-wrap:wrap;gap:10px;max-width:520px}.contact-form input{flex:1;min-width:200px;padding:12px 14px;border-radius:9px;border:1px solid var(--border);background:var(--surface);color:var(--text);font:inherit}
.form-feedback{width:100%;color:#4ade80;font-size:.88rem}
@media(max-width:760px){.grid-3{grid-template-columns:1fr}}`,
    js: SHARED_NAV_JS,
  },
  {
    id: 'meridian-corporate-biz',
    name: 'Meridian Business Pro',
    category: 'Business Websites',
    description: 'Executive corporate and service agency website with navy-gold palette, capability cards, client metrics, and direct quote form.',
    isFree: true,
    popular: true,
    latest: false,
    accentHex: '#eab308',
    bgHex: '#0b1220',
    pages: ['Home', 'Solutions', 'Results', 'Contact'],
    defaultBusinessHint: 'Consulting firm, real estate, construction, or agency',
    seoKeywords: 'business website template, corporate site, agency landing page',
    html: `<header class="site-header">
  <div class="wrap nav-row">
    <a class="brand" href="#home">MERIDIAN</a>
    <button class="menu-toggle" type="button" aria-label="Toggle Menu">&#9776;</button>
    <nav class="nav-links"><a href="#solutions">Solutions</a><a href="#results">Results</a><a href="#contact">Get Quote</a></nav>
  </div>
</header>
<main id="home">
  <section class="hero wrap">
    <p class="eyebrow">Trusted Business Partner</p>
    <h1>Delivering reliable growth solutions since 2018.</h1>
    <p class="lead">Strategic planning, transparent execution, and dedicated client care designed for long-term commercial success.</p>
    <div class="hero-actions"><a class="btn-primary" href="#contact">Request Proposal</a><a class="btn-ghost" href="https://wa.me/919999999999">Call / WhatsApp</a></div>
  </section>
  <section id="solutions" class="section wrap">
    <h2>Our Expertise</h2>
    <div class="grid-3">
      <article class="card"><h3>Advisory</h3><p>Clear market roadmap tailored to your budget and city.</p></article>
      <article class="card"><h3>Delivery</h3><p>Dedicated project lead from planning through handover.</p></article>
      <article class="card"><h3>Support</h3><p>Prompt updates and reporting every week.</p></article>
    </div>
  </section>
  <section id="results" class="section wrap kpi-row">
    <div><strong>180+</strong><span>Clients served</span></div>
    <div><strong>96%</strong><span>On-time delivery</span></div>
    <div><strong>12 yrs</strong><span>Team experience</span></div>
  </section>
  <section id="contact" class="section wrap">
    <h2>Start a Conversation</h2>
    <form data-contact-form class="contact-form">
      <input type="text" placeholder="Company or Full Name" required />
      <input type="tel" placeholder="Phone Number" required />
      <textarea rows="3" placeholder="Project details..." required></textarea>
      <button type="submit" class="btn-primary">Send Inquiry</button>
      <p class="form-feedback" style="display:none"></p>
    </form>
  </section>
</main>
<footer class="footer wrap"><span>&copy; 2026 Meridian Business</span><span>Quality · Integrity · Speed</span></footer>`,
    css: `:root{--bg:#0b1220;--surface:#121d33;--border:rgba(234,179,8,.24);--text:#f8fafc;--muted:#a9b8cf;--accent:#eab308}
*{box-sizing:border-box;margin:0;padding:0}html{scroll-behavior:smooth}
body{background:var(--bg);color:var(--text);font-family:'Segoe UI',system-ui,sans-serif;line-height:1.65}
.wrap{width:min(1100px,92%);margin:0 auto}
.site-header{position:sticky;top:0;z-index:20;background:rgba(11,18,32,.92);border-bottom:1px solid var(--border)}
.nav-row{display:flex;justify-content:space-between;align-items:center;padding:16px 0}
.brand{font-weight:800;letter-spacing:.12em;color:var(--accent);text-decoration:none}
.nav-links{display:flex;gap:22px}.nav-links a{color:var(--muted);text-decoration:none}.nav-links a:hover{color:var(--text)}
.menu-toggle{display:none;background:none;border:1px solid var(--border);color:var(--text);padding:6px 10px;border-radius:8px}
.hero{padding:76px 0 54px;max-width:740px}.eyebrow{color:var(--accent);font-weight:700;font-size:.82rem;text-transform:uppercase;letter-spacing:.1em;margin-bottom:10px}
h1{font-size:clamp(2.1rem,4.5vw,3.4rem);line-height:1.1;margin-bottom:16px}.lead{color:var(--muted);margin-bottom:26px}
.hero-actions{display:flex;flex-wrap:wrap;gap:12px}
.btn-primary{padding:12px 24px;border-radius:9px;background:var(--accent);color:#140e02;font-weight:700;text-decoration:none;border:none;cursor:pointer}
.btn-ghost{padding:12px 24px;border-radius:9px;border:1px solid var(--border);color:var(--text);text-decoration:none;font-weight:600}
.section{padding:48px 0}h2{font-size:1.8rem;margin-bottom:20px}
.grid-3{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}
.card{background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:24px}.card h3{color:var(--accent);margin-bottom:8px}.card p{color:var(--muted);font-size:.94rem}
.kpi-row{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;text-align:center;border-top:1px solid var(--border);border-bottom:1px solid var(--border)}
.kpi-row strong{display:block;font-size:2rem;color:var(--accent)}.kpi-row span{color:var(--muted);font-size:.86rem}
.contact-form{max-width:540px;display:grid;gap:12px}.contact-form input,.contact-form textarea{padding:12px 14px;border-radius:9px;border:1px solid var(--border);background:var(--surface);color:var(--text);font:inherit}
.form-feedback{color:#4ade80;font-size:.88rem}
.footer{display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;padding:26px 0 40px;color:var(--muted);font-size:.84rem;border-top:1px solid var(--border)}
@media(max-width:820px){.grid-3,.kpi-row{grid-template-columns:1fr}.menu-toggle{display:block}.nav-links{display:none;position:absolute;top:100%;left:0;right:0;flex-direction:column;background:var(--bg);padding:16px 4%;border-bottom:1px solid var(--border)}.nav-links.open{display:flex}}`,
    js: SHARED_NAV_JS,
  },
  {
    id: 'royal-bazaar-ecom',
    name: 'RoyalBazaar Storefront',
    category: 'E-commerce Websites',
    description: 'Luxury retail & online shop storefront with product grid, working interactive shopping cart drawer, and WhatsApp order checkout.',
    isFree: true,
    popular: true,
    latest: true,
    accentHex: '#e11d48',
    bgHex: '#fff9f5',
    pages: ['Home', 'Shop', 'Cart', 'Contact'],
    defaultBusinessHint: 'Boutique, menswear, jewellery, electronics, or gift shop',
    seoKeywords: 'ecommerce website template, online store, shopping cart whatsapp',
    html: `<header class="site-header">
  <div class="wrap nav-row">
    <a class="brand" href="#home">RoyalBazaar</a>
    <nav class="nav-links"><a href="#shop">Collection</a><a href="#contact">Support</a><button type="button" id="cart-btn" class="cart-pill">Cart (<span id="cart-count">0</span>)</button></nav>
  </div>
</header>
<main id="home">
  <section class="hero wrap">
    <p class="eyebrow">New Season Arrival</p>
    <h1>Handcrafted styles delivered to your doorstep.</h1>
    <p class="lead">Add products straight to your bag and confirm orders directly on WhatsApp — fast, simple, zero login needed.</p>
    <a class="btn-primary" href="#shop">Shop Collection</a>
  </section>
  <section id="shop" class="section wrap">
    <h2>Featured Products</h2>
    <div class="grid-3">
      <article class="product"><div class="swatch s1"></div><h3>Heritage Silk Kurta</h3><p class="price">&#8377;2,499</p><button type="button" class="btn-add" data-item="Heritage Silk Kurta" data-price="2499">Add to Cart</button></article>
      <article class="product"><div class="swatch s2"></div><h3>Classic Leather Watch</h3><p class="price">&#8377;3,999</p><button type="button" class="btn-add" data-item="Classic Leather Watch" data-price="3999">Add to Cart</button></article>
      <article class="product"><div class="swatch s3"></div><h3>Signature Linen Shirt</h3><p class="price">&#8377;1,899</p><button type="button" class="btn-add" data-item="Signature Linen Shirt" data-price="1899">Add to Cart</button></article>
    </div>
  </section>
  <section id="cart-summary" class="section wrap cart-box">
    <h2>Your Shopping Bag</h2>
    <p id="cart-list">No items added yet.</p>
    <strong id="cart-total">Total: &#8377;0</strong>
    <div><a id="wa-checkout" class="btn-primary" href="https://wa.me/919999999999">Order on WhatsApp</a></div>
  </section>
</main>
<footer class="footer wrap" id="contact"><span>&copy; 2026 RoyalBazaar</span><span>Fast Shipping · WhatsApp Checkout</span></footer>`,
    css: `:root{--bg:#fff9f5;--surface:#ffffff;--border:#f1dfd6;--text:#1f1614;--muted:#6e5b55;--accent:#e11d48}
*{box-sizing:border-box;margin:0;padding:0}html{scroll-behavior:smooth}
body{background:var(--bg);color:var(--text);font-family:'Segoe UI',system-ui,sans-serif;line-height:1.6}
.wrap{width:min(1080px,92%);margin:0 auto}
.site-header{background:var(--surface);border-bottom:1px solid var(--border);position:sticky;top:0;z-index:20}
.nav-row{display:flex;justify-content:space-between;align-items:center;padding:16px 0}
.brand{font-family:Georgia,serif;font-weight:700;font-size:1.35rem;color:var(--text);text-decoration:none}
.nav-links{display:flex;align-items:center;gap:18px}.nav-links a{color:var(--muted);text-decoration:none;font-size:.92rem}
.cart-pill{padding:7px 14px;border-radius:8px;border:1px solid var(--accent);background:var(--accent);color:#fff;font-weight:700;cursor:pointer}
.hero{padding:68px 0 44px;max-width:700px}.eyebrow{color:var(--accent);font-weight:700;font-size:.82rem;text-transform:uppercase;letter-spacing:.1em;margin-bottom:8px}
h1{font-family:Georgia,serif;font-size:clamp(2rem,4.5vw,3.3rem);line-height:1.12;margin-bottom:14px}.lead{color:var(--muted);margin-bottom:24px}
.btn-primary{display:inline-block;padding:11px 22px;border-radius:8px;background:var(--accent);color:#fff;font-weight:700;text-decoration:none;border:none;cursor:pointer}
.section{padding:42px 0}h2{font-family:Georgia,serif;font-size:1.8rem;margin-bottom:18px}
.grid-3{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}
.product{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:16px;display:grid;gap:10px}
.swatch{height:150px;border-radius:10px}.s1{background:linear-gradient(135deg,#fda4af,#be123c)}.s2{background:linear-gradient(135deg,#d6c2b0,#6b4f3a)}.s3{background:linear-gradient(135deg,#cbd5e1,#475569)}
.price{font-weight:800;font-size:1.1rem;color:var(--accent)}
.btn-add{padding:10px 16px;border-radius:8px;border:1px solid var(--text);background:var(--text);color:#fff;font-weight:600;cursor:pointer}
.cart-box{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:24px;display:grid;gap:12px}
.footer{display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;padding:28px 0 40px;color:var(--muted);font-size:.85rem;border-top:1px solid var(--border);margin-top:24px}
@media(max-width:780px){.grid-3{grid-template-columns:1fr}}`,
    js: `var cart=[];function renderCart(){var c=document.getElementById('cart-count');var l=document.getElementById('cart-list');var t=document.getElementById('cart-total');var wa=document.getElementById('wa-checkout');if(c)c.textContent=String(cart.length);var sum=cart.reduce(function(a,b){return a+b.price;},0);if(l)l.textContent=cart.length?cart.map(function(i){return i.name+' (Rs.'+i.price+')';}).join(', '):'No items added yet.';if(t)t.textContent='Total: Rs.'+sum;if(wa)wa.href='https://wa.me/919999999999?text='+encodeURIComponent('Hello, I want to order: '+cart.map(function(i){return i.name;}).join(', ')+' Total Rs.'+sum);}
document.querySelectorAll('.btn-add').forEach(function(b){b.addEventListener('click',function(){cart.push({name:b.dataset.item,price:Number(b.dataset.price||0)});renderCart();});});
var cb=document.getElementById('cart-btn');if(cb)cb.addEventListener('click',function(){document.getElementById('cart-summary').scrollIntoView({behavior:'smooth'});});${SHARED_NAV_JS}`,
  },
  {
    id: 'spice-table-restaurant',
    name: 'SpiceTable Bistro',
    category: 'Restaurant Websites',
    description: 'Warm appetizing restaurant & cafe website with categorized menu cards, opening hours, table reservation form, and WhatsApp booking.',
    isFree: true,
    popular: true,
    latest: false,
    accentHex: '#d97706',
    bgHex: '#18100c',
    pages: ['Home', 'Menu', 'Hours', 'Reserve'],
    defaultBusinessHint: 'Restaurant, biryani house, cafe, bakery, or catering',
    seoKeywords: 'restaurant website template, cafe menu site, table reservation',
    html: `<header class="site-header">
  <div class="wrap nav-row">
    <a class="brand" href="#home">SpiceTable</a>
    <nav class="nav-links"><a href="#menu">Menu</a><a href="#reserve">Reserve Table</a></nav>
  </div>
</header>
<main id="home">
  <section class="hero wrap">
    <p class="eyebrow">Freshly Cooked Daily</p>
    <h1>Authentic flavors served warm to your table.</h1>
    <p class="lead">Family-friendly dining, freshly ground spices, quick takeaway, and direct WhatsApp table bookings.</p>
    <a class="btn-primary" href="#reserve">Book a Table</a>
  </section>
  <section id="menu" class="section wrap">
    <h2>Signature Dishes</h2>
    <div class="grid-3">
      <article class="card"><h3>Royal Dum Biryani</h3><p>Slow-cooked saffron rice with aromatic spices.</p><strong>&#8377;299</strong></article>
      <article class="card"><h3>Tandoori Platter</h3><p>Smoky charcoal-grilled starter assortment.</p><strong>&#8377;449</strong></article>
      <article class="card"><h3>Masala Filter Coffee</h3><p>Rich South Indian brew poured fresh to order.</p><strong>&#8377;99</strong></article>
    </div>
  </section>
  <section id="reserve" class="section wrap reserve-box">
    <div><h2>Opening Hours &amp; Booking</h2><p>Open Daily: 11:30 AM – 11:00 PM<br/>Dine-in · Takeaway · Catering</p><a class="btn-primary" href="https://wa.me/919999999999">Order on WhatsApp</a></div>
    <form data-contact-form class="contact-form">
      <input type="text" placeholder="Your Name" required />
      <input type="number" min="1" placeholder="Number of Guests" required />
      <input type="tel" placeholder="Phone Number" required />
      <button type="submit" class="btn-primary">Reserve Now</button>
      <p class="form-feedback" style="display:none"></p>
    </form>
  </section>
</main>
<footer class="footer wrap"><span>&copy; 2026 SpiceTable Bistro</span><span>Fresh · Warm · Delicious</span></footer>`,
    css: `:root{--bg:#18100c;--surface:#261913;--border:rgba(217,119,6,.3);--text:#fff7ed;--muted:#d6bfb0;--accent:#f59e0b}
*{box-sizing:border-box;margin:0;padding:0}html{scroll-behavior:smooth}
body{background:radial-gradient(circle at 80% 0%,rgba(245,158,11,.14),transparent 40%),var(--bg);color:var(--text);font-family:'Segoe UI',system-ui,sans-serif;line-height:1.6}
.wrap{width:min(1040px,92%);margin:0 auto}
.site-header{background:rgba(24,16,12,.92);border-bottom:1px solid var(--border);position:sticky;top:0;z-index:20}
.nav-row{display:flex;justify-content:space-between;align-items:center;padding:16px 0}
.brand{font-family:Georgia,serif;font-weight:700;font-size:1.35rem;color:var(--accent);text-decoration:none}
.nav-links{display:flex;gap:20px}.nav-links a{color:var(--muted);text-decoration:none}.nav-links a:hover{color:var(--accent)}
.hero{padding:72px 0 46px;max-width:720px}.eyebrow{color:var(--accent);font-weight:700;font-size:.82rem;text-transform:uppercase;letter-spacing:.1em;margin-bottom:10px}
h1{font-family:Georgia,serif;font-size:clamp(2.1rem,4.6vw,3.4rem);line-height:1.1;margin-bottom:14px}.lead{color:var(--muted);margin-bottom:24px}
.btn-primary{display:inline-block;padding:12px 22px;border-radius:9px;background:var(--accent);color:#1f1103;font-weight:700;text-decoration:none;border:none;cursor:pointer}
.section{padding:44px 0}h2{font-family:Georgia,serif;font-size:1.85rem;margin-bottom:18px}
.grid-3{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
.card{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:22px}.card h3{margin-bottom:6px}.card p{color:var(--muted);font-size:.92rem;margin-bottom:10px}.card strong{color:var(--accent);font-size:1.15rem}
.reserve-box{display:grid;grid-template-columns:1fr 1fr;gap:26px;background:var(--surface);border:1px solid var(--border);border-radius:16px;padding:28px}.reserve-box p{color:var(--muted);margin:10px 0 18px}
.contact-form{display:grid;gap:12px}.contact-form input{padding:12px 14px;border-radius:9px;border:1px solid var(--border);background:var(--bg);color:var(--text);font:inherit}
.form-feedback{color:#4ade80;font-size:.88rem}
.footer{display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;padding:26px 0 40px;color:var(--muted);font-size:.84rem;border-top:1px solid var(--border)}
@media(max-width:780px){.grid-3,.reserve-box{grid-template-columns:1fr}}`,
    js: SHARED_NAV_JS,
  },
  {
    id: 'atelier-portfolio',
    name: 'Atelier Creative Folio',
    category: 'Portfolio Websites',
    description: 'Editorial portfolio & creator showcase with large serif headline, selected works cards, bio section, and direct hire inquiry.',
    isFree: true,
    popular: false,
    latest: true,
    accentHex: '#c084fc',
    bgHex: '#0f0c14',
    pages: ['Home', 'Works', 'About', 'Hire'],
    defaultBusinessHint: 'Designer, photographer, developer, architect, or freelancer',
    seoKeywords: 'portfolio website template, creative showcase, freelancer site',
    html: `<header class="site-header wrap"><a class="brand" href="#home">Atelier</a><nav class="nav-links"><a href="#works">Works</a><a href="#hire">Hire Me</a></nav></header>
<main id="home">
  <section class="hero wrap">
    <p class="eyebrow">Selected Works 2026</p>
    <h1>Crafting memorable digital brands &amp; visual stories.</h1>
    <p class="lead">Independent design &amp; engineering studio helping founders launch sharp products, websites, and identities.</p>
    <a class="btn-primary" href="#hire">Discuss a Project</a>
  </section>
  <section id="works" class="section wrap">
    <div class="grid-2">
      <article class="work" data-tilt><div class="poster p1">01</div><h3>Fintech Brand Identity</h3><p>Design system, web app, and launch film.</p></article>
      <article class="work" data-tilt><div class="poster p2">02</div><h3>Luxury Retail Experience</h3><p>Mobile-first storefront with crisp motion.</p></article>
    </div>
  </section>
  <section id="hire" class="section wrap hire-box">
    <h2>Available for select projects</h2>
    <p>Reach out with your timeline and goals.</p>
    <a class="btn-primary" href="https://wa.me/919999999999">Message on WhatsApp</a>
  </section>
</main>
<footer class="footer wrap"><span>&copy; 2026 Atelier Portfolio</span><span>Design · Code · Motion</span></footer>`,
    css: `:root{--bg:#0f0c14;--surface:#181322;--border:rgba(192,132,252,.25);--text:#faf5ff;--muted:#bfb2d1;--accent:#c084fc}
*{box-sizing:border-box;margin:0;padding:0}html{scroll-behavior:smooth}
body{background:var(--bg);color:var(--text);font-family:'Segoe UI',system-ui,sans-serif;line-height:1.6}
.wrap{width:min(1040px,92%);margin:0 auto}
.site-header{display:flex;justify-content:space-between;align-items:center;padding:20px 0;border-bottom:1px solid var(--border)}
.brand{font-family:Georgia,serif;font-size:1.4rem;color:var(--text);text-decoration:none;font-style:italic}
.nav-links{display:flex;gap:22px}.nav-links a{color:var(--muted);text-decoration:none}.nav-links a:hover{color:var(--accent)}
.hero{padding:76px 0 46px;max-width:740px}.eyebrow{color:var(--accent);font-size:.82rem;font-weight:700;text-transform:uppercase;letter-spacing:.12em;margin-bottom:10px}
h1{font-family:Georgia,serif;font-size:clamp(2.2rem,5vw,3.8rem);line-height:1.06;margin-bottom:16px;font-weight:500}.lead{color:var(--muted);margin-bottom:26px}
.btn-primary{display:inline-block;padding:12px 24px;border-radius:9px;background:var(--accent);color:#140821;font-weight:700;text-decoration:none}
.section{padding:44px 0}.grid-2{display:grid;grid-template-columns:1fr 1fr;gap:22px}
.work{background:var(--surface);border:1px solid var(--border);border-radius:16px;padding:18px;transition:transform .25s ease}
.poster{height:180px;border-radius:12px;display:flex;align-items:flex-end;justify-content:flex-start;padding:18px;font-family:Georgia,serif;font-size:2.4rem;font-weight:700;color:rgba(255,255,255,.85);margin-bottom:14px}
.p1{background:linear-gradient(135deg,#6b21a8,#312e81)}.p2{background:linear-gradient(135deg,#9333ea,#be185d)}
.work h3{margin-bottom:4px}.work p{color:var(--muted);font-size:.92rem}
.hire-box{text-align:center;border-top:1px solid var(--border);padding:52px 0}.hire-box p{color:var(--muted);margin:10px 0 20px}
.footer{display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;padding:26px 0 40px;color:var(--muted);font-size:.84rem;border-top:1px solid var(--border)}
@media(max-width:740px){.grid-2{grid-template-columns:1fr}}`,
    js: SHARED_NAV_JS,
  },
];
