export type Language = 'en' | 'te';
export type ThemeMode = 'plum' | 'obsidian' | 'royal';
export type DashboardColor =
  | 'purple'
  | 'sapphire'
  | 'emerald'
  | 'crimson'
  | 'purple-red'
  | 'green-yellow'
  | 'grey-brown';

export type NavId =
  | 'dashboard'
  | 'free-templates'
  | 'create'
  | 'ai-generator'
  | 'live-editor'
  | 'code-editor'
  | 'projects'
  | 'download'
  | 'seo'
  | 'gbp'
  | 'hosting'
  | 'ssl'
  | 'android'
  | 'play-store'
  | 'customers'
  | 'emails'
  | 'settings';

export interface UserProfile {
  ownerId: string;
  displayName?: string;
  brandName: string;
  logoUrl?: string;
  language: Language;
  theme: ThemeMode;
  contactEmail?: string;
  contactPhone?: string;
  whatsappNumber?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Project {
  id: string;
  ownerId: string;
  name: string;
  businessName?: string;
  category: string;
  description?: string;
  theme?: string;
  pages?: string[];
  html: string;
  css: string;
  js: string;
  status: 'draft' | 'published' | 'archived';
  liveUrl?: string;
  whatsapp?: string;
  contactEmail?: string;
  contactPhone?: string;
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AnimationPreset {
  id: string;
  ownerId: string;
  name: string;
  sceneType: 'prism' | 'watch' | 'pavilion' | 'orbital';
  accentHex: string;
  speed: number;
  autoRotate: boolean;
  scrollLinked?: boolean;
  bgPreset: 'plum' | 'obsidian' | 'twilight';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  ownerId: string;
  name: string;
  category: string;
  price: number;
  currency: string;
  imageUrl?: string;
  description?: string;
  stock: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Order {
  id: string;
  ownerId: string;
  orderRef: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  totalAmount: number;
  currency: string;
  itemCount: number;
  itemsSummary?: string;
  status: 'pending' | 'confirmed' | 'paid' | 'delivered';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomerRecord {
  id: string;
  ownerId: string;
  name: string;
  email: string;
  phone?: string;
  websiteUrl?: string;
  projectId?: string;
  projectDetails?: string;
  paymentStatus: 'unpaid' | 'partial' | 'paid';
  deliveryStatus: 'queued' | 'in_progress' | 'review' | 'delivered';
  liveStatus?: string;
  sslStatus?: string;
  seoScore?: number;
  googleReady: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EmailLog {
  id: string;
  ownerId: string;
  recipientName: string;
  recipientEmail: string;
  phone?: string;
  orderRef?: string;
  amount?: string;
  templateType: string;
  subject: string;
  details?: string;
  status: 'sent' | 'failed' | 'not_configured';
  provider: string;
  errorMessage?: string;
  createdAt?: unknown;
}

export interface SslCheck {
  id: string;
  ownerId: string;
  domain: string;
  valid: boolean;
  issuer?: string;
  protocol?: string;
  validTo?: string;
  daysRemaining?: number;
  dnsResolved: boolean;
  autoRenew: boolean;
  errorMessage?: string;
  createdAt?: unknown;
}

export interface DeploymentRecord {
  id: string;
  ownerId: string;
  projectId?: string;
  domain: string;
  provider: string;
  status: 'pending' | 'dns_verified' | 'manual_required' | 'failed';
  dnsRecord?: string;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AndroidAppConfig {
  id: string;
  ownerId: string;
  appName: string;
  packageName: string;
  versionName: string;
  versionCode: number;
  startUrl?: string;
  primaryColor: string;
  splashText?: string;
  shortDesc?: string;
  fullDesc?: string;
  status: 'configured' | 'starter_exported' | 'awaiting_play_console';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GoogleBusinessProfile {
  id: string;
  ownerId: string;
  businessName: string;
  category?: string;
  address?: string;
  phone?: string;
  hours?: string;
  websiteUrl?: string;
  description?: string;
  mapsLink?: string;
  updatedAt?: unknown;
}

export interface ServerHealth {
  ok: boolean;
  geminiConfigured: boolean;
  smtpConfigured: boolean;
  smtpFrom?: string;
}
