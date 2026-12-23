import dotenv from 'dotenv';
dotenv.config();

import express, { type Request, type Response, type NextFunction } from 'express';
import dns from 'node:dns/promises';
import net from 'node:net';
import tls from 'node:tls';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import nodemailer from 'nodemailer';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const PUBLISHED_DIR = path.resolve(__dirname, 'published_sites');
const PUBLISH_SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,58}[a-z0-9])?$/;

let cachedFirebaseProjectId = '';
function getFirebaseProjectId(): string {
  if (cachedFirebaseProjectId) return cachedFirebaseProjectId;
  try {
    const raw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    cachedFirebaseProjectId = String(parsed.projectId || '').trim();
  } catch {
    cachedFirebaseProjectId = '';
  }
  return cachedFirebaseProjectId;
}

let cachedGoogleCerts: { certs: Record<string, string>; expiresAt: number } | null = null;
async function getGooglePublicCerts(): Promise<Record<string, string>> {
  if (cachedGoogleCerts && Date.now() < cachedGoogleCerts.expiresAt) {
    return cachedGoogleCerts.certs;
  }
  const resp = await fetch('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com', {
    signal: AbortSignal.timeout(6000),
  });
  if (!resp.ok) {
    throw new Error('Could not verify login certificate.');
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cc = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cc.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Math.max(60, Math.min(3600, Number(maxAgeMatch[1]))) * 1000 : 1800_000;
  cachedGoogleCerts = { certs, expiresAt: Date.now() + ttlMs };
  return certs;
}

function decodeJwtSegment(seg: string): Record<string, unknown> {
  const normalized = seg.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
  return JSON.parse(Buffer.from(padded, 'base64').toString('utf8')) as Record<string, unknown>;
}

async function verifyFirebaseBearerToken(req: Request): Promise<{ uid: string; email: string } | null> {
  const authHeader = String(req.headers.authorization || '');
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const projectId = getFirebaseProjectId();
  if (!projectId) return null;

  try {
    const header = decodeJwtSegment(parts[0]);
    const payload = decodeJwtSegment(parts[1]);
    if (header.alg !== 'RS256' || typeof header.kid !== 'string') return null;

    const certs = await getGooglePublicCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();

    const sigNorm = parts[2].replace(/-/g, '+').replace(/_/g, '/');
    const sigPadded = sigNorm.padEnd(sigNorm.length + ((4 - (sigNorm.length % 4)) % 4), '=');
    const sigValid = verifier.verify(cert, Buffer.from(sigPadded, 'base64'));
    if (!sigValid) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.aud !== projectId) return null;
    if (payload.iss !== `https://securetoken.google.com/${projectId}`) return null;
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
    if (typeof payload.iat !== 'number' || payload.iat > nowSec + 60) return null;
    if (typeof payload.sub !== 'string' || !payload.sub) return null;
    if (payload.email_verified !== true) return null;

    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : '',
    };
  } catch {
    return null;
  }
}

function normalizePublishSlug(raw: string): string | null {
  const cleaned = String(raw || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');
  if (!cleaned || !PUBLISH_SLUG_RE.test(cleaned)) return null;
  return cleaned;
}

function resolvePublishedPath(filename: string): string | null {
  const resolved = path.resolve(PUBLISHED_DIR, filename);
  if (!resolved.startsWith(PUBLISHED_DIR + path.sep)) return null;
  return resolved;
}

function buildPublishedHtml(input: {
  title: string;
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string;
  html: string;
  css: string;
  js: string;
}): string {
  const safeTitle = String(input.seoTitle || input.title || 'Published Website')
    .replace(/[<>]/g, '')
    .slice(0, 160);
  const safeDesc = String(input.seoDescription || `${safeTitle} — Built with Software Developer Lakshmi`)
    .replace(/"/g, '&quot;')
    .replace(/[<>]/g, '')
    .slice(0, 360);
  const safeKeywords = String(input.seoKeywords || '')
    .replace(/"/g, '&quot;')
    .replace(/[<>]/g, '')
    .slice(0, 300);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <meta name="description" content="${safeDesc}" />
  ${safeKeywords ? `<meta name="keywords" content="${safeKeywords}" />` : ''}
  <style>${input.css.slice(0, 120_000)}</style>
</head>
<body>
${input.html.slice(0, 220_000)}
<script>try{${input.js.slice(0, 100_000)}}catch(e){console.error(e);}</script>
</body>
</html>`;
}

// Shared server-side Gemini client (never expose API key to browser)
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
    process.env.SMTP_USER?.trim() &&
    process.env.SMTP_PASS?.trim()
  );
}

// Strict SSRF protection helpers
function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some(Number.isNaN)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const norm = ip.toLowerCase();
    if (norm === '::1' || norm === '::') return true;
    if (norm.startsWith('fc') || norm.startsWith('fd') || norm.startsWith('fe80')) return true;
    if (norm.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(norm.replace('::ffff:', ''));
    }
    return false;
  }
  return true;
}

function normalizeDomain(raw: string): string | null {
  const trimmed = String(raw || '').trim().toLowerCase();
  if (!trimmed || trimmed.length > 253) return null;
  let host = trimmed;
  try {
    if (trimmed.includes('://')) {
      host = new URL(trimmed).hostname.toLowerCase();
    } else {
      host = trimmed.split('/')[0].split(':')[0];
    }
  } catch {
    return null;
  }
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return null;
  }
  const domainRegex = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
  if (!domainRegex.test(host)) return null;
  return host;
}

async function validateExternalUrl(rawUrl: string): Promise<{ url: URL; hostname: string }> {
  const candidate = String(rawUrl || '').trim();
  if (!candidate) throw new Error('Please enter a website URL.');
  const withScheme = /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    throw new Error('Invalid URL format.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS URLs are permitted.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Local or internal hostnames are blocked.');
  }
  if (net.isIP(hostname) && isPrivateOrReservedIp(hostname)) {
    throw new Error('Private or reserved IP addresses are blocked.');
  }
  const records = await dns.lookup(hostname, { all: true });
  if (!records.length) {
    throw new Error(`DNS lookup returned no addresses for ${hostname}.`);
  }
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error('Target resolves to a restricted private address.');
    }
  }
  return { url: parsed, hostname };
}

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function extractMeta(html: string, name: string): string {
  const re = new RegExp(
    `<meta[^>]+(?:name|property)=["']${name}["'][^>]+content=["']([^"']*)["'][^>]*>|<meta[^>]+content=["']([^"']*)["'][^>]+(?:name|property)=["']${name}["'][^>]*>`,
    'i'
  );
  const m = html.match(re);
  return (m?.[1] || m?.[2] || '').trim();
}

function inspectTls(hostname: string): Promise<{
  authorized: boolean;
  authorizationError: string | null;
  protocol: string | null;
  issuer: string | null;
  subject: string | null;
  validFrom: string | null;
  validTo: string | null;
  daysRemaining: number | null;
}> {
  return new Promise((resolve, reject) => {
    const socket = tls.connect(
      {
        host: hostname,
        port: 443,
        servername: hostname,
        rejectUnauthorized: false,
        timeout: 8000,
      },
      () => {
        try {
          const cert = socket.getPeerCertificate();
          const authorized = socket.authorized;
          const authErr = socket.authorizationError ? String(socket.authorizationError) : null;
          const protocol = socket.getProtocol() || null;
          if (!cert || !cert.valid_to) {
            socket.end();
            reject(new Error('No SSL certificate presented by server.'));
            return;
          }
          const validToDate = new Date(cert.valid_to);
          const daysRemaining = Math.floor((validToDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
          const issuerParts = cert.issuer
            ? [cert.issuer.O, cert.issuer.CN].filter(Boolean).join(' · ')
            : null;
          const subjectName = Array.isArray(cert.subject?.CN) ? cert.subject.CN[0] || null : (cert.subject?.CN || null);
          socket.end();
          resolve({
            authorized,
            authorizationError: authErr,
            protocol,
            issuer: issuerParts || null,
            subject: subjectName,
            validFrom: cert.valid_from || null,
            validTo: validToDate.toISOString(),
            daysRemaining,
          });
        } catch (err) {
          socket.end();
          reject(err);
        }
      }
    );
    socket.on('timeout', () => {
      socket.destroy();
      reject(new Error('TLS handshake timed out after 8 seconds.'));
    });
    socket.on('error', (err) => {
      reject(err);
    });
  });
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // Lightweight per-IP in-memory rate limiter for expensive/network routes
  const rateBuckets = new Map<string, { count: number; resetAt: number }>();
  const rateLimit = (maxPerMinute: number) => (req: Request, res: Response, next: NextFunction) => {
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local').split(',')[0].trim();
    const key = `${req.path}:${ip}`;
    const now = Date.now();
    const entry = rateBuckets.get(key);
    if (!entry || now > entry.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
      next();
      return;
    }
    if (entry.count >= maxPerMinute) {
      res.status(429).json({ ok: false, error: 'Too many requests. Please wait a minute and try again.' });
      return;
    }
    entry.count += 1;
    next();
  };

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // 1. Health & real integration status (never reveals keys)
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(getGeminiClient()),
      smtpConfigured: isSmtpConfigured(),
      smtpFrom: isSmtpConfigured() ? (process.env.SMTP_FROM || process.env.SMTP_USER || '') : '',
    });
  });

  // 2. Real Gemini AI Website Generator (Interactions API)
  app.post('/api/ai/generate-website', rateLimit(15), async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        ok: false,
        error: 'Gemini AI API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const prompt = String(req.body?.prompt || '').trim().slice(0, 4000);
    const websiteType = String(req.body?.websiteType || 'Business Website').trim().slice(0, 100);
    const brandName = String(req.body?.brandName || '').trim().slice(0, 120);
    const language = req.body?.language === 'te' ? 'Telugu and English bilingual' : 'English';
    const isFast = req.body?.speed !== 'detailed';

    if (!prompt || prompt.length < 5) {
      res.status(400).json({ ok: false, error: 'Please describe the website you want to generate (at least 5 characters).' });
      return;
    }

    const systemInstruction = isFast
      ? `You are a fast senior frontend web designer. Build a sleek, modern, mobile-responsive single-page website with concise, clean HTML5, CSS3, and minimal vanilla JS so it loads fast.
Language: ${language}.
- html: ONLY body inner HTML (no <html>/<head>/<body>/<style>/<script>). Include header/nav, hero with CTA, 3-4 feature/service cards, about/highlight, compact contact section/form, and footer.
- css: Concise responsive CSS using CSS variables, refined dark/gold or domain-matching palette, crisp typography, smooth hover effects, and mobile media query.
- js: Minimal vanilla JS for mobile menu toggle and contact form confirmation (no alert()).
- No external broken image URLs; use CSS gradients or simple inline SVG accents.`
      : `You are a senior frontend web designer building clean, modern, mobile-responsive websites with semantic HTML5, modern CSS3 (no external CDNs needed), and vanilla JavaScript.
Language preference: ${language}.
Generate complete, production-ready code for a standalone single-page website.
- html: Return ONLY the body inner HTML markup (do not include <html>, <head>, <body>, or <script>/<style> tags; put styles in css and scripts in js). Use semantic sections (header, hero, features/services, showcase/menu/products, about, contact form, footer).
- css: Return complete responsive CSS with CSS variables, refined dark-purple/gold or domain-appropriate palette, crisp typography, mobile media queries, smooth hover states, and clean spacing.
- js: Return clean vanilla JavaScript for interactive mobile menu toggle, smooth scroll, and working client-side form validation/feedback (no alert()).
- Ensure high contrast and WCAG readability.
- Never use broken external image URLs; use clean CSS gradients, geometric SVG emblems, or crisp editorial cards instead.`;

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: `Website Type: ${websiteType}\nBrand Name: ${brandName || 'Infer appropriate brand name'}\nRequirements: ${prompt}`,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: isFast ? 'minimal' : 'low',
        },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string', description: 'Short project title' },
              summary: { type: 'string', description: 'Concise summary of sections generated' },
              seoTitle: { type: 'string', description: 'SEO title under 65 chars' },
              seoDescription: { type: 'string', description: 'Meta description under 160 chars' },
              seoKeywords: { type: 'string', description: 'Comma-separated SEO keywords' },
              html: { type: 'string', description: 'Body inner HTML markup only' },
              css: { type: 'string', description: 'Complete responsive stylesheet' },
              js: { type: 'string', description: 'Vanilla JavaScript for interactions' },
            },
            required: ['title', 'summary', 'seoTitle', 'seoDescription', 'seoKeywords', 'html', 'css', 'js'],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ ok: false, error: 'AI service returned an empty response. Please try again.' });
        return;
      }

      const parsed = JSON.parse(raw);
      res.json({ ok: true, result: parsed });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to generate website via Gemini API.';
      console.error('[AI Generate Error]', message);
      res.status(502).json({ ok: false, error: message });
    }
  });

  // 2b. Real Gemini AI SEO Optimizer (Interactions API)
  app.post('/api/ai/optimize-seo', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        ok: false,
        error: 'Gemini AI API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to use AI Optimize SEO.',
      });
      return;
    }

    const siteName = String(req.body?.siteName || '').trim().slice(0, 120);
    const websiteUrl = String(req.body?.websiteUrl || '').trim().slice(0, 300);
    const currentTitle = String(req.body?.pageTitle || '').trim().slice(0, 160);
    const currentDesc = String(req.body?.metaDescription || '').trim().slice(0, 360);
    const currentKeywords = String(req.body?.keywords || '').trim().slice(0, 300);

    if (!siteName && !currentTitle) {
      res.status(400).json({ ok: false, error: 'Enter a Site Name or Page Title before running AI Optimize SEO.' });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: `Site Name: ${siteName}\nWebsite URL: ${websiteUrl}\nCurrent Title: ${currentTitle}\nCurrent Description: ${currentDesc}\nCurrent Keywords: ${currentKeywords}`,
        system_instruction:
          'You are an expert technical SEO strategist. Return concise, high-converting Google Search metadata strictly tailored to the given site. Keep pageTitle under 60 characters, metaDescription between 110 and 155 characters, and keywords as 5-8 comma-separated lowercase terms. Return clean plain text with no markdown or quotes.',
        generation_config: {
          thinking_level: 'minimal',
        },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              pageTitle: { type: 'string', description: 'Google SERP title under 60 characters' },
              metaDescription: { type: 'string', description: 'Google SERP meta description 110-155 characters' },
              keywords: { type: 'string', description: '5-8 comma-separated SEO keywords' },
            },
            required: ['pageTitle', 'metaDescription', 'keywords'],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ ok: false, error: 'AI service returned an empty SEO response. Please try again.' });
        return;
      }
      const parsed = JSON.parse(raw);
      res.json({ ok: true, result: parsed });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to optimize SEO via Gemini API.';
      console.error('[AI SEO Optimize Error]', message);
      res.status(502).json({ ok: false, error: message });
    }
  });

  // 2c. Real Gemini AI Template Customizer (Interactions API)
  app.post('/api/ai/customize-template', rateLimit(15), async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        ok: false,
        error: 'Gemini AI API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to generate customized websites.',
      });
      return;
    }

    const isFast = req.body?.speed !== 'detailed';
    const templateName = String(req.body?.templateName || 'Website Template').trim().slice(0, 120);
    const templateCategory = String(req.body?.templateCategory || 'Business Website').trim().slice(0, 80);
    const templateHtml = String(req.body?.templateHtml || '').slice(0, isFast ? 14000 : 24000);
    const templateCss = String(req.body?.templateCss || '').slice(0, isFast ? 12000 : 24000);
    const templateJs = String(req.body?.templateJs || '').slice(0, isFast ? 6000 : 12000);

    const businessName = String(req.body?.businessName || '').trim().slice(0, 120);
    const businessCategory = String(req.body?.businessCategory || templateCategory).trim().slice(0, 80);
    const businessDescription = String(req.body?.businessDescription || '').trim().slice(0, 1500);
    const whatsapp = String(req.body?.whatsapp || '').replace(/[^\d+]/g, '').slice(0, 24);
    const contactEmail = String(req.body?.contactEmail || '').trim().slice(0, 160);
    const contactPhone = String(req.body?.contactPhone || '').trim().slice(0, 40);
    const hasLogo = Boolean(req.body?.hasLogo);
    const photoCount = Math.max(0, Math.min(8, Number(req.body?.photoCount || 0)));

    if (!businessName) {
      res.status(400).json({ ok: false, error: 'Please enter your Business Name before generating the website.' });
      return;
    }
    if (!businessDescription || businessDescription.length < 10) {
      res.status(400).json({ ok: false, error: 'Please enter a short Business Description (at least 10 characters).' });
      return;
    }

    const systemInstruction = `You are a senior web designer and frontend developer customizing a real standalone HTML5/CSS3/JS template for a real business.
Keep the template's visual sophistication, layout structure, responsive media queries, smooth scrolling, and subtle 3D CSS perspective/motion animations, while replacing ALL demo brand names, headings, copy, services/products, stats, testimonials, navigation labels, contact info, and footer details with authentic, high-converting content written specifically for the user's business.

Rules:
- html: Return ONLY body inner HTML markup (NO <html>, <head>, <body>, <style>, or <script> tags).
- Include working navigation links pointing to real section IDs, clear contact section with working form feedback, and a direct WhatsApp button/link (${whatsapp ? `https://wa.me/${whatsapp.replace(/^\+/, '')}` : 'https://wa.me/'}) when WhatsApp is provided.
- If hasLogo is true, place <img data-user-logo="true" alt="${businessName} logo" style="height:36px;width:auto;object-fit:contain;border-radius:8px;" /> inside the header brand area (the app will inject the real uploaded logo data URL automatically).
- If photoCount > 0, include up to ${photoCount} clean <img data-user-photo="0" ... /> (0-indexed up to ${Math.max(0, photoCount - 1)}) inside the hero or showcase/gallery cards with responsive sizing (width:100%;height:220px;object-fit:cover;border-radius:12px;) so the app injects the real uploaded photos automatically.
- Never use broken external image URLs (no unsplash, picsum, placeholder.com). Use clean inline SVG icons/artwork or rich CSS gradients wherever no user photo marker is used.
- css: Return complete responsive CSS with smooth scroll, CSS variables, crisp typography, mobile media queries, 3D tilt/depth hover transitions, and WCAG AA contrast.
- js: Return clean vanilla JavaScript for mobile menu toggle, smooth scroll, subtle scroll-reveal / 3D card hover tilt, and client-side contact form confirmation (never use alert()).`;

    const inputPrompt = `Selected Template: ${templateName} (${templateCategory})
Business Name: ${businessName}
Business Category: ${businessCategory}
Business Description: ${businessDescription}
WhatsApp: ${whatsapp || 'Not provided'}
Contact Email: ${contactEmail || 'Not provided'}
Contact Phone: ${contactPhone || 'Not provided'}
Has Uploaded Logo: ${hasLogo ? 'yes' : 'no'}
Uploaded Photo Count: ${photoCount}

--- BASE TEMPLATE HTML ---
${templateHtml}

--- BASE TEMPLATE CSS ---
${templateCss}

--- BASE TEMPLATE JS ---
${templateJs}`;

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: inputPrompt,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: isFast ? 'minimal' : 'low',
        },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string', description: 'Customized website title' },
              summary: { type: 'string', description: 'Brief summary of customizations applied' },
              seoTitle: { type: 'string', description: 'SEO meta title under 65 characters' },
              seoDescription: { type: 'string', description: 'SEO meta description under 160 characters' },
              seoKeywords: { type: 'string', description: 'Comma-separated SEO keywords' },
              html: { type: 'string', description: 'Customized body inner HTML markup only' },
              css: { type: 'string', description: 'Complete responsive CSS' },
              js: { type: 'string', description: 'Vanilla JavaScript for interactions' },
            },
            required: ['title', 'summary', 'seoTitle', 'seoDescription', 'seoKeywords', 'html', 'css', 'js'],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ ok: false, error: 'AI service returned an empty response. Please try again.' });
        return;
      }
      const parsed = JSON.parse(raw);
      res.json({ ok: true, result: parsed });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to customize template via Gemini API.';
      console.error('[AI Customize Template Error]', message);
      res.status(502).json({ ok: false, error: message });
    }
  });

  // 3. Real SSRF-safe Live Website & SEO Checker (validates every redirect hop)
  app.post('/api/check-seo', rateLimit(25), async (req: Request, res: Response) => {
    try {
      let currentTarget = (await validateExternalUrl(req.body?.url)).url;
      const start = Date.now();
      let response: globalThis.Response | null = null;
      const maxRedirects = 4;

      for (let hop = 0; hop <= maxRedirects; hop += 1) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 9000);
        const hopRes = await fetch(currentTarget.toString(), {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: { 'User-Agent': 'SoftwareDeveloperLakshmi-Audit/1.0' },
        });
        clearTimeout(timeout);

        if (hopRes.status >= 300 && hopRes.status < 400) {
          const location = hopRes.headers.get('location');
          if (!location) {
            response = hopRes;
            break;
          }
          if (hop === maxRedirects) {
            throw new Error('Too many redirects while auditing URL.');
          }
          const nextUrl = new URL(location, currentTarget);
          currentTarget = (await validateExternalUrl(nextUrl.toString())).url;
          continue;
        }
        response = hopRes;
        break;
      }

      if (!response) {
        throw new Error('No response received from target URL.');
      }

      const finalUrl = currentTarget.toString();
      const responseTimeMs = Date.now() - start;
      const html = await response.text();
      const sample = html.slice(0, 300_000);

      const titleMatch = sample.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const title = titleMatch ? stripTags(titleMatch[1]).slice(0, 200) : '';
      const metaDescription = extractMeta(sample, 'description').slice(0, 400);
      const viewport = extractMeta(sample, 'viewport');
      const ogTitle = extractMeta(sample, 'og:title');
      const ogImage = extractMeta(sample, 'og:image');
      const robotsMeta = extractMeta(sample, 'robots');
      const hasCanonical = /<link[^>]+rel=["']canonical["'][^>]*>/i.test(sample);
      const h1Matches = sample.match(/<h1[\s>]/gi) || [];
      const imgTags = sample.match(/<img\b[^>]*>/gi) || [];
      const imgsWithAlt = imgTags.filter((tag) => /\balt=["'][^"']+["']/i.test(tag)).length;
      const isHttps = finalUrl.startsWith('https://');

      const checks = [
        { label: 'HTTPS Secure', pass: isHttps, detail: isHttps ? 'HTTPS active' : 'Using HTTP' },
        { label: 'Page Title (10–65 chars)', pass: title.length >= 10 && title.length <= 65, detail: `${title.length} chars` },
        { label: 'Meta Description (50–160 chars)', pass: metaDescription.length >= 50 && metaDescription.length <= 160, detail: `${metaDescription.length} chars` },
        { label: 'Mobile Viewport Meta', pass: Boolean(viewport), detail: viewport || 'Missing' },
        { label: 'Single H1 Heading', pass: h1Matches.length === 1, detail: `${h1Matches.length} found` },
        { label: 'Canonical Link Tag', pass: hasCanonical, detail: hasCanonical ? 'Present' : 'Missing' },
        { label: 'OpenGraph Title', pass: Boolean(ogTitle), detail: ogTitle ? 'Present' : 'Missing' },
        { label: 'OpenGraph Image', pass: Boolean(ogImage), detail: ogImage ? 'Present' : 'Missing' },
        { label: 'Image Alt Coverage', pass: imgTags.length === 0 || imgsWithAlt === imgTags.length, detail: `${imgsWithAlt}/${imgTags.length} images have alt text` },
      ];
      const passedCount = checks.filter((c) => c.pass).length;
      const score = Math.round((passedCount / checks.length) * 100);

      let robotsTxtFound = false;
      let sitemapFound = false;
      try {
        const origin = new URL(finalUrl).origin;
        const [rRes, sRes] = await Promise.all([
          fetch(`${origin}/robots.txt`, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(4000) }).catch(() => null),
          fetch(`${origin}/sitemap.xml`, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(4000) }).catch(() => null),
        ]);
        robotsTxtFound = Boolean(rRes?.ok);
        sitemapFound = Boolean(sRes?.ok);
      } catch {
        // ignore optional HEAD errors
      }

      res.json({
        ok: true,
        url: finalUrl,
        statusCode: response.status,
        responseTimeMs,
        isHttps,
        title,
        metaDescription,
        viewport,
        robotsMeta,
        h1Count: h1Matches.length,
        hasCanonical,
        robotsTxtFound,
        sitemapFound,
        mobileFriendly: Boolean(viewport),
        score,
        checks,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to audit URL.';
      res.status(400).json({ ok: false, error: message });
    }
  });

  // 4. Real TLS Certificate & DNS SSL Inspector
  app.post('/api/check-ssl', rateLimit(25), async (req: Request, res: Response) => {
    const domain = normalizeDomain(req.body?.domain);
    if (!domain) {
      res.status(400).json({ ok: false, error: 'Please enter a valid public domain name (e.g. example.com).' });
      return;
    }

    let dnsAddresses: string[] = [];
    let dnsResolved = false;
    try {
      const addrs = await dns.resolve4(domain);
      for (const ip of addrs) {
        if (isPrivateOrReservedIp(ip)) {
          res.status(400).json({ ok: false, error: 'Domain resolves to a private/restricted IP address.' });
          return;
        }
      }
      dnsAddresses = addrs;
      dnsResolved = addrs.length > 0;
    } catch {
      dnsResolved = false;
    }

    if (!dnsResolved) {
      res.json({
        ok: true,
        domain,
        dnsResolved: false,
        dnsAddresses: [],
        valid: false,
        issuer: null,
        protocol: null,
        validTo: null,
        daysRemaining: null,
        error: 'DNS A record could not be resolved for this domain.',
      });
      return;
    }

    try {
      const cert = await inspectTls(domain);
      res.json({
        ok: true,
        domain,
        dnsResolved: true,
        dnsAddresses,
        valid: Boolean(cert.authorized && (cert.daysRemaining ?? -1) > 0),
        authorized: cert.authorized,
        authorizationError: cert.authorizationError,
        issuer: cert.issuer,
        subject: cert.subject,
        protocol: cert.protocol,
        validFrom: cert.validFrom,
        validTo: cert.validTo,
        daysRemaining: cert.daysRemaining,
        error: cert.authorized ? null : cert.authorizationError || 'Certificate is not trusted by system CA.',
      });
    } catch (err: unknown) {
      res.json({
        ok: true,
        domain,
        dnsResolved: true,
        dnsAddresses,
        valid: false,
        issuer: null,
        protocol: null,
        validTo: null,
        daysRemaining: null,
        error: err instanceof Error ? err.message : 'TLS inspection failed.',
      });
    }
  });

  // 5. Real DNS Lookup for Domain & Hosting page
  app.post('/api/hosting/check-dns', rateLimit(25), async (req: Request, res: Response) => {
    const domain = normalizeDomain(req.body?.domain);
    if (!domain) {
      res.status(400).json({ ok: false, error: 'Enter a valid domain name such as example.com.' });
      return;
    }
    const [a, cname, txt] = await Promise.all([
      dns.resolve4(domain).catch(() => [] as string[]),
      dns.resolveCname(domain).catch(() => [] as string[]),
      dns.resolveTxt(domain).catch(() => [] as string[][]),
    ]);
    res.json({
      ok: true,
      domain,
      resolved: a.length > 0 || cname.length > 0,
      aRecords: a,
      cnameRecords: cname,
      txtRecords: txt.map((parts) => parts.join('')).slice(0, 10),
    });
  });

  // 6. Real Email Dispatch (SMTP only when genuinely configured)
  app.post('/api/email/send', rateLimit(15), async (req: Request, res: Response) => {
    const to = String(req.body?.to || '').trim().slice(0, 180);
    const subject = String(req.body?.subject || '').replace(/[\r\n]/g, ' ').trim().slice(0, 200);
    const text = String(req.body?.text || '').trim().slice(0, 10_000);
    const recipientName = String(req.body?.recipientName || '').trim().slice(0, 120);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      res.status(400).json({ ok: false, error: 'Please provide a valid recipient email address.' });
      return;
    }
    if (!subject || !text) {
      res.status(400).json({ ok: false, error: 'Subject and message body are required.' });
      return;
    }

    if (!isSmtpConfigured()) {
      res.status(503).json({
        ok: false,
        configured: false,
        provider: 'SMTP',
        error: 'Email delivery is not configured on the server yet. Add SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS in Settings > Secrets to send real emails.',
      });
      return;
    }

    try {
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: process.env.SMTP_SECURE === 'true',
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      });
      const from = process.env.SMTP_FROM || process.env.SMTP_USER;
      const info = await transporter.sendMail({
        from,
        to: recipientName ? `"${recipientName.replace(/["\r\n]/g, '')}" <${to}>` : to,
        subject,
        text,
      });
      res.json({
        ok: true,
        configured: true,
        provider: 'SMTP',
        messageId: info.messageId,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'SMTP dispatch failed.';
      console.error('[SMTP Send Error]', message);
      res.status(502).json({
        ok: false,
        configured: true,
        provider: 'SMTP',
        error: message,
      });
    }
  });

  // 6. Genuine Android build toolchain inspection (read-only, no shell)
  app.get('/api/android/toolchain', async (_req: Request, res: Response) => {
    const checkBinary = (bin: string, args: string[]): Promise<{ available: boolean; detail: string }> =>
      new Promise((resolve) => {
        execFile(bin, args, { timeout: 3000 }, (err, stdout, stderr) => {
          if (err) {
            resolve({ available: false, detail: 'Not installed on cloud server' });
            return;
          }
          const line = String(stdout || stderr || '')
            .split(/\r?\n/)
            .map((l) => l.trim())
            .find(Boolean);
          resolve({ available: true, detail: line || 'Installed' });
        });
      });

    const [java, gradle] = await Promise.all([
      checkBinary('java', ['-version']),
      checkBinary('gradle', ['-version']),
    ]);
    const sdkEnv = process.env.ANDROID_HOME?.trim() || process.env.ANDROID_SDK_ROOT?.trim() || '';
    const sdkExists = Boolean(sdkEnv && fs.existsSync(sdkEnv));

    res.json({
      ok: true,
      java,
      gradle,
      androidSdk: {
        available: sdkExists,
        detail: sdkExists ? sdkEnv : 'Not installed on cloud server',
      },
      checkedAt: new Date().toISOString(),
    });
  });

  // 7. Real Automatic Website Publishing to /sites/:slug (verified owner, sandboxed output)
  app.get('/api/publish-site/mine', rateLimit(30), async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerToken(req);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Please sign in with a verified Google account.' });
      return;
    }
    try {
      if (!fs.existsSync(PUBLISHED_DIR)) {
        res.json({ ok: true, sites: [] });
        return;
      }
      const files = fs.readdirSync(PUBLISHED_DIR).filter((f) => f.endsWith('.meta.json'));
      const sites: { slug: string; title: string; path: string; updatedAt: string }[] = [];
      for (const f of files) {
        const metaPath = resolvePublishedPath(f);
        if (!metaPath) continue;
        try {
          const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as {
            slug?: string;
            ownerId?: string;
            title?: string;
            updatedAt?: string;
          };
          if (meta.ownerId === authUser.uid && meta.slug && PUBLISH_SLUG_RE.test(meta.slug)) {
            sites.push({
              slug: meta.slug,
              title: meta.title || meta.slug,
              path: `/sites/${meta.slug}`,
              updatedAt: meta.updatedAt || '',
            });
          }
        } catch {
          // skip corrupt metadata
        }
      }
      sites.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      res.json({ ok: true, sites });
    } catch {
      res.status(500).json({ ok: false, error: 'Could not list published sites.' });
    }
  });

  app.post('/api/publish-site', rateLimit(20), async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerToken(req);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Please sign in with a verified Google account before publishing.' });
      return;
    }
    const slug = normalizePublishSlug(String(req.body?.slug || req.body?.title || ''));
    if (!slug) {
      res.status(400).json({ ok: false, error: 'Enter a valid website link name (letters, numbers, and hyphens only).' });
      return;
    }
    const html = String(req.body?.html || '');
    const css = String(req.body?.css || '');
    const js = String(req.body?.js || '');
    const title = String(req.body?.title || slug).trim().slice(0, 120);
    if (!html.trim()) {
      res.status(400).json({ ok: false, error: 'Website HTML is empty. Generate or add website content first.' });
      return;
    }

    const htmlPath = resolvePublishedPath(`${slug}.html`);
    const metaPath = resolvePublishedPath(`${slug}.meta.json`);
    if (!htmlPath || !metaPath) {
      res.status(400).json({ ok: false, error: 'Invalid website link name.' });
      return;
    }

    try {
      fs.mkdirSync(PUBLISHED_DIR, { recursive: true });
      if (fs.existsSync(metaPath)) {
        const existingMeta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as { ownerId?: string };
        if (existingMeta.ownerId && existingMeta.ownerId !== authUser.uid) {
          res.status(409).json({
            ok: false,
            error: `The URL slug "${slug}" is already used by another account. Try a different link name.`,
          });
          return;
        }
      }

      const standalone = buildPublishedHtml({
        title,
        seoTitle: String(req.body?.seoTitle || ''),
        seoDescription: String(req.body?.seoDescription || ''),
        seoKeywords: String(req.body?.seoKeywords || ''),
        html,
        css,
        js,
      });
      const updatedAt = new Date().toISOString();
      fs.writeFileSync(htmlPath, standalone, 'utf8');
      fs.writeFileSync(
        metaPath,
        JSON.stringify({ slug, ownerId: authUser.uid, title, updatedAt }),
        'utf8'
      );

      res.json({
        ok: true,
        slug,
        path: `/sites/${slug}`,
        updatedAt,
      });
    } catch {
      res.status(500).json({ ok: false, error: 'Failed to save published website on server.' });
    }
  });

  app.post('/api/publish-site/delete', rateLimit(20), async (req: Request, res: Response) => {
    const authUser = await verifyFirebaseBearerToken(req);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Please sign in with a verified Google account.' });
      return;
    }
    const slug = normalizePublishSlug(String(req.body?.slug || ''));
    if (!slug) {
      res.status(400).json({ ok: false, error: 'Invalid website link name.' });
      return;
    }
    const htmlPath = resolvePublishedPath(`${slug}.html`);
    const metaPath = resolvePublishedPath(`${slug}.meta.json`);
    if (!htmlPath || !metaPath) {
      res.status(400).json({ ok: false, error: 'Invalid website link name.' });
      return;
    }
    try {
      if (fs.existsSync(metaPath)) {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as { ownerId?: string };
        if (meta.ownerId && meta.ownerId !== authUser.uid) {
          res.status(403).json({ ok: false, error: 'You do not own this published website URL.' });
          return;
        }
      }
      if (fs.existsSync(htmlPath)) fs.unlinkSync(htmlPath);
      if (fs.existsSync(metaPath)) fs.unlinkSync(metaPath);
      res.json({ ok: true, slug });
    } catch {
      res.status(500).json({ ok: false, error: 'Failed to delete published website.' });
    }
  });

  // Public sandboxed standalone website route
  app.get('/sites/:slug', (req: Request, res: Response) => {
    const slug = String(req.params.slug || '').toLowerCase().trim();
    if (!PUBLISH_SLUG_RE.test(slug)) {
      res.status(404).type('html').send('<!doctype html><html><body style="font-family:sans-serif;padding:40px;"><h1>Website Not Found</h1><p>This link is invalid.</p></body></html>');
      return;
    }
    const htmlPath = resolvePublishedPath(`${slug}.html`);
    if (!htmlPath || !fs.existsSync(htmlPath)) {
      res.status(404).type('html').send('<!doctype html><html><body style="font-family:sans-serif;padding:40px;"><h1>Website Not Published</h1><p>No live website exists at this link.</p></body></html>');
      return;
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', 'sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox;');
    res.sendFile(htmlPath);
  });

  // Direct standalone Software Developer Lakshmi index.html download
  app.get('/download/index.html', (_req: Request, res: Response) => {
    const candidates = [
      path.resolve(__dirname, 'dist', 'software-developer-lakshmi-index.html'),
      path.resolve(__dirname, 'public', 'software-developer-lakshmi-index.html'),
    ];
    const filePath = candidates.find((p) => fs.existsSync(p));
    if (!filePath) {
      res.status(404).type('text').send('index.html download file not found.');
      return;
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', 'attachment; filename="index.html"');
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(filePath);
  });

  // Frontend serving (Vite dev middleware or built dist/)
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Software Developer Lakshmi server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
