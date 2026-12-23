import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  UserProfile,
  Project,
  AnimationPreset,
  Product,
  Order,
  CustomerRecord,
  EmailLog,
  SslCheck,
  DeploymentRecord,
  AndroidAppConfig,
  GoogleBusinessProfile,
} from '../types';

const clamp = (val: string | undefined, max: number) => (val ?? '').trim().slice(0, max);

// Allow empty string or http/https URLs only (blocks javascript:, vbscript:, data:)
const safeUrl = (val: string | undefined, max: number): string => {
  const trimmed = clamp(val, max);
  if (!trimmed) return '';
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.toString().slice(0, max);
  } catch {
    return '';
  }
};

// Generic scoped collection fetch (always bounded by limit + ownerId filter)
async function fetchOwned<T extends { id: string }>(colName: string, ownerId: string, maxItems = 100): Promise<T[]> {
  try {
    const q = query(collection(db, colName), where('ownerId', '==', ownerId), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as T);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colName);
  }
}

function sortByCreatedDesc<T extends { createdAt?: unknown; updatedAt?: unknown }>(items: T[]): T[] {
  const getMs = (v: unknown) => {
    if (!v) return 0;
    if (typeof v === 'object' && v !== null && 'toMillis' in v && typeof (v as { toMillis: () => number }).toMillis === 'function') {
      return (v as { toMillis: () => number }).toMillis();
    }
    return 0;
  };
  return [...items].sort((a, b) => (getMs(b.updatedAt) || getMs(b.createdAt)) - (getMs(a.updatedAt) || getMs(a.createdAt)));
}

// Users / Profile Settings
export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }
}

export async function saveUserProfile(uid: string, patch: Partial<UserProfile>, isNew: boolean): Promise<void> {
  const ref = doc(db, 'users', uid);
  const payload = {
    displayName: clamp(patch.displayName, 120),
    brandName: clamp(patch.brandName || 'Software Developer Lakshmi', 120),
    logoUrl: safeUrl(patch.logoUrl, 1000),
    language: patch.language === 'te' ? 'te' : 'en',
    theme: patch.theme === 'obsidian' || patch.theme === 'royal' ? patch.theme : 'plum',
    contactEmail: clamp(patch.contactEmail, 180),
    contactPhone: clamp(patch.contactPhone, 40),
    whatsappNumber: clamp(patch.whatsappNumber, 40),
    updatedAt: serverTimestamp(),
  };
  try {
    if (isNew) {
      await setDoc(ref, { ownerId: uid, ...payload, createdAt: serverTimestamp() });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `users/${uid}`);
  }
}

// Projects
export async function listProjects(uid: string) {
  return sortByCreatedDesc(await fetchOwned<Project>('projects', uid, 100));
}

export async function createProject(uid: string, data: Omit<Project, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>): Promise<string> {
  try {
    const safePages = Array.isArray(data.pages) ? data.pages.map((p) => String(p).slice(0, 60)).slice(0, 10) : [];
    const docRef = await addDoc(collection(db, 'projects'), {
      ownerId: uid,
      name: clamp(data.name || 'Untitled Website', 120),
      businessName: clamp(data.businessName, 120),
      category: clamp(data.category || 'Business', 60),
      description: clamp(data.description, 1200),
      theme: clamp(data.theme || 'Royal Plum & Gold', 60),
      pages: safePages,
      html: (data.html || '').slice(0, 200000),
      css: (data.css || '').slice(0, 100000),
      js: (data.js || '').slice(0, 100000),
      status: data.status === 'published' || data.status === 'archived' ? data.status : 'draft',
      liveUrl: safeUrl(data.liveUrl, 500),
      whatsapp: clamp(data.whatsapp, 40),
      contactEmail: clamp(data.contactEmail, 180),
      contactPhone: clamp(data.contactPhone, 40),
      seoTitle: clamp(data.seoTitle, 160),
      seoDescription: clamp(data.seoDescription, 360),
      seoKeywords: clamp(data.seoKeywords, 300),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'projects');
  }
}

export async function updateProject(id: string, patch: Partial<Omit<Project, 'id' | 'ownerId' | 'createdAt'>>) {
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.name !== undefined) clean.name = clamp(patch.name, 120);
    if (patch.businessName !== undefined) clean.businessName = clamp(patch.businessName, 120);
    if (patch.category !== undefined) clean.category = clamp(patch.category, 60);
    if (patch.description !== undefined) clean.description = clamp(patch.description, 1200);
    if (patch.theme !== undefined) clean.theme = clamp(patch.theme, 60);
    if (patch.pages !== undefined) clean.pages = patch.pages.map((p) => String(p).slice(0, 60)).slice(0, 10);
    if (patch.html !== undefined) clean.html = patch.html.slice(0, 200000);
    if (patch.css !== undefined) clean.css = patch.css.slice(0, 100000);
    if (patch.js !== undefined) clean.js = patch.js.slice(0, 100000);
    if (patch.status !== undefined) clean.status = patch.status;
    if (patch.liveUrl !== undefined) clean.liveUrl = safeUrl(patch.liveUrl, 500);
    if (patch.whatsapp !== undefined) clean.whatsapp = clamp(patch.whatsapp, 40);
    if (patch.contactEmail !== undefined) clean.contactEmail = clamp(patch.contactEmail, 180);
    if (patch.contactPhone !== undefined) clean.contactPhone = clamp(patch.contactPhone, 40);
    if (patch.seoTitle !== undefined) clean.seoTitle = clamp(patch.seoTitle, 160);
    if (patch.seoDescription !== undefined) clean.seoDescription = clamp(patch.seoDescription, 360);
    if (patch.seoKeywords !== undefined) clean.seoKeywords = clamp(patch.seoKeywords, 300);
    await updateDoc(doc(db, 'projects', id), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `projects/${id}`);
  }
}

export async function deleteOwnedDoc(colName: string, id: string) {
  try {
    await deleteDoc(doc(db, colName, id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${colName}/${id}`);
  }
}

// 3D Animations
export async function listAnimations(uid: string) {
  return sortByCreatedDesc(await fetchOwned<AnimationPreset>('animations', uid, 50));
}

export async function createAnimation(uid: string, data: Omit<AnimationPreset, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) {
  try {
    const docRef = await addDoc(collection(db, 'animations'), {
      ownerId: uid,
      name: clamp(data.name, 100),
      sceneType: data.sceneType,
      accentHex: /^#[0-9a-fA-F]{6}$/.test(data.accentHex) ? data.accentHex : '#eab308',
      speed: Math.min(5, Math.max(0, Number(data.speed) || 1)),
      autoRotate: Boolean(data.autoRotate),
      scrollLinked: Boolean(data.scrollLinked),
      bgPreset: data.bgPreset,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'animations');
  }
}

// Products
export async function listProducts(uid: string) {
  return sortByCreatedDesc(await fetchOwned<Product>('products', uid, 100));
}

export async function createProduct(uid: string, data: Omit<Product, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) {
  try {
    const docRef = await addDoc(collection(db, 'products'), {
      ownerId: uid,
      name: clamp(data.name, 120),
      category: clamp(data.category || 'General', 60),
      price: Math.max(0, Math.min(10000000, Number(data.price) || 0)),
      currency: clamp(data.currency || 'INR', 8),
      imageUrl: safeUrl(data.imageUrl, 1000),
      description: clamp(data.description, 800),
      stock: Math.max(0, Math.min(1000000, Math.floor(Number(data.stock) || 0))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'products');
  }
}

// Orders
export async function listOrders(uid: string) {
  return sortByCreatedDesc(await fetchOwned<Order>('orders', uid, 100));
}

export async function createOrder(uid: string, data: Omit<Order, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) {
  try {
    const docRef = await addDoc(collection(db, 'orders'), {
      ownerId: uid,
      orderRef: clamp(data.orderRef, 60),
      customerName: clamp(data.customerName, 120),
      customerEmail: clamp(data.customerEmail, 180),
      customerPhone: clamp(data.customerPhone, 40),
      totalAmount: Math.max(0, Number(data.totalAmount) || 0),
      currency: clamp(data.currency || 'INR', 8),
      itemCount: Math.max(1, Math.min(1000, Math.floor(Number(data.itemCount) || 1))),
      itemsSummary: clamp(data.itemsSummary, 1000),
      status: data.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'orders');
  }
}

export async function updateOrderStatus(id: string, status: Order['status']) {
  try {
    await updateDoc(doc(db, 'orders', id), { status, updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${id}`);
  }
}

// Customers
export async function listCustomers(uid: string) {
  return sortByCreatedDesc(await fetchOwned<CustomerRecord>('customers', uid, 100));
}

export async function createCustomer(uid: string, data: Omit<CustomerRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) {
  try {
    const docRef = await addDoc(collection(db, 'customers'), {
      ownerId: uid,
      name: clamp(data.name, 120),
      email: clamp(data.email, 180),
      phone: clamp(data.phone, 40),
      websiteUrl: safeUrl(data.websiteUrl, 500),
      projectId: clamp(data.projectId, 128),
      projectDetails: clamp(data.projectDetails, 1200),
      paymentStatus: data.paymentStatus,
      deliveryStatus: data.deliveryStatus,
      liveStatus: clamp(data.liveStatus || 'Unchecked', 80),
      sslStatus: clamp(data.sslStatus || 'Unchecked', 80),
      seoScore: Math.max(0, Math.min(100, Math.round(Number(data.seoScore) || 0))),
      googleReady: Boolean(data.googleReady),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'customers');
  }
}

export async function updateCustomer(id: string, patch: Partial<Omit<CustomerRecord, 'id' | 'ownerId' | 'createdAt'>>) {
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.name !== undefined) clean.name = clamp(patch.name, 120);
    if (patch.email !== undefined) clean.email = clamp(patch.email, 180);
    if (patch.phone !== undefined) clean.phone = clamp(patch.phone, 40);
    if (patch.websiteUrl !== undefined) clean.websiteUrl = safeUrl(patch.websiteUrl, 500);
    if (patch.projectId !== undefined) clean.projectId = clamp(patch.projectId, 128);
    if (patch.projectDetails !== undefined) clean.projectDetails = clamp(patch.projectDetails, 1200);
    if (patch.paymentStatus !== undefined) clean.paymentStatus = patch.paymentStatus;
    if (patch.deliveryStatus !== undefined) clean.deliveryStatus = patch.deliveryStatus;
    if (patch.liveStatus !== undefined) clean.liveStatus = clamp(patch.liveStatus, 80);
    if (patch.sslStatus !== undefined) clean.sslStatus = clamp(patch.sslStatus, 80);
    if (patch.seoScore !== undefined) clean.seoScore = Math.max(0, Math.min(100, Math.round(Number(patch.seoScore) || 0)));
    if (patch.googleReady !== undefined) clean.googleReady = Boolean(patch.googleReady);
    await updateDoc(doc(db, 'customers', id), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `customers/${id}`);
  }
}

// Email Logs
export async function listEmailLogs(uid: string) {
  return sortByCreatedDesc(await fetchOwned<EmailLog>('emailLogs', uid, 100));
}

export async function createEmailLog(uid: string, data: Omit<EmailLog, 'id' | 'ownerId' | 'createdAt'>) {
  try {
    const docRef = await addDoc(collection(db, 'emailLogs'), {
      ownerId: uid,
      recipientName: clamp(data.recipientName, 120),
      recipientEmail: clamp(data.recipientEmail, 180),
      phone: clamp(data.phone, 40),
      orderRef: clamp(data.orderRef, 80),
      amount: clamp(data.amount, 40),
      templateType: clamp(data.templateType, 60),
      subject: clamp(data.subject, 200),
      details: clamp(data.details, 1500),
      status: data.status,
      provider: clamp(data.provider, 60),
      errorMessage: clamp(data.errorMessage, 500),
      createdAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'emailLogs');
  }
}

export async function updateEmailLogStatus(id: string, status: EmailLog['status'], provider: string, errorMessage?: string) {
  try {
    await updateDoc(doc(db, 'emailLogs', id), {
      status,
      provider: clamp(provider, 60),
      errorMessage: clamp(errorMessage, 500),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `emailLogs/${id}`);
  }
}

// SSL Checks
export async function listSslChecks(uid: string) {
  return sortByCreatedDesc(await fetchOwned<SslCheck>('sslChecks', uid, 50));
}

export async function createSslCheck(uid: string, data: Omit<SslCheck, 'id' | 'ownerId' | 'createdAt'>) {
  try {
    const docRef = await addDoc(collection(db, 'sslChecks'), {
      ownerId: uid,
      domain: clamp(data.domain, 253),
      valid: Boolean(data.valid),
      issuer: clamp(data.issuer, 240),
      protocol: clamp(data.protocol, 40),
      validTo: clamp(data.validTo, 80),
      daysRemaining: Number.isFinite(data.daysRemaining) ? Number(data.daysRemaining) : 0,
      dnsResolved: Boolean(data.dnsResolved),
      autoRenew: Boolean(data.autoRenew),
      errorMessage: clamp(data.errorMessage, 400),
      createdAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'sslChecks');
  }
}

export async function toggleSslAutoRenew(id: string, autoRenew: boolean) {
  try {
    await updateDoc(doc(db, 'sslChecks', id), { autoRenew: Boolean(autoRenew) });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `sslChecks/${id}`);
  }
}

// Deployments
export async function listDeployments(uid: string) {
  return sortByCreatedDesc(await fetchOwned<DeploymentRecord>('deployments', uid, 50));
}

export async function createDeployment(uid: string, data: Omit<DeploymentRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) {
  try {
    const docRef = await addDoc(collection(db, 'deployments'), {
      ownerId: uid,
      projectId: clamp(data.projectId, 128),
      domain: clamp(data.domain, 253),
      provider: clamp(data.provider, 80),
      status: data.status,
      dnsRecord: clamp(data.dnsRecord, 400),
      notes: clamp(data.notes, 800),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'deployments');
  }
}

// Android Apps
export async function listAndroidApps(uid: string) {
  return sortByCreatedDesc(await fetchOwned<AndroidAppConfig>('androidApps', uid, 50));
}

export async function createAndroidApp(uid: string, data: Omit<AndroidAppConfig, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) {
  try {
    const docRef = await addDoc(collection(db, 'androidApps'), {
      ownerId: uid,
      appName: clamp(data.appName, 100),
      packageName: clamp(data.packageName, 160),
      versionName: clamp(data.versionName || '1.0.0', 32),
      versionCode: Math.max(1, Math.min(100000, Math.floor(Number(data.versionCode) || 1))),
      startUrl: safeUrl(data.startUrl, 500),
      primaryColor: /^#[0-9a-fA-F]{6}$/.test(data.primaryColor) ? data.primaryColor : '#eab308',
      splashText: clamp(data.splashText, 100),
      shortDesc: clamp(data.shortDesc, 200),
      fullDesc: clamp(data.fullDesc, 1500),
      status: data.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'androidApps');
  }
}

export async function updateAndroidApp(id: string, patch: Partial<Omit<AndroidAppConfig, 'id' | 'ownerId' | 'createdAt'>>) {
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.appName !== undefined) clean.appName = clamp(patch.appName, 100);
    if (patch.packageName !== undefined) clean.packageName = clamp(patch.packageName, 160);
    if (patch.versionName !== undefined) clean.versionName = clamp(patch.versionName, 32);
    if (patch.versionCode !== undefined) clean.versionCode = Math.max(1, Math.min(100000, Math.floor(Number(patch.versionCode) || 1)));
    if (patch.startUrl !== undefined) clean.startUrl = safeUrl(patch.startUrl, 500);
    if (patch.primaryColor !== undefined) clean.primaryColor = /^#[0-9a-fA-F]{6}$/.test(patch.primaryColor) ? patch.primaryColor : '#eab308';
    if (patch.splashText !== undefined) clean.splashText = clamp(patch.splashText, 100);
    if (patch.shortDesc !== undefined) clean.shortDesc = clamp(patch.shortDesc, 200);
    if (patch.fullDesc !== undefined) clean.fullDesc = clamp(patch.fullDesc, 1500);
    if (patch.status !== undefined) clean.status = patch.status;
    await updateDoc(doc(db, 'androidApps', id), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `androidApps/${id}`);
  }
}

// Google Business Profile
export async function getGoogleBusiness(uid: string): Promise<GoogleBusinessProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'googleBusiness', uid));
    return snap.exists() ? { id: snap.id, ...(snap.data() as Omit<GoogleBusinessProfile, 'id'>) } : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `googleBusiness/${uid}`);
  }
}

export async function saveGoogleBusiness(uid: string, data: Omit<GoogleBusinessProfile, 'id' | 'ownerId' | 'updatedAt'>) {
  try {
    await setDoc(doc(db, 'googleBusiness', uid), {
      ownerId: uid,
      businessName: clamp(data.businessName, 160),
      category: clamp(data.category, 100),
      address: clamp(data.address, 400),
      phone: clamp(data.phone, 40),
      hours: clamp(data.hours, 240),
      websiteUrl: safeUrl(data.websiteUrl, 500),
      description: clamp(data.description, 1200),
      mapsLink: safeUrl(data.mapsLink, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `googleBusiness/${uid}`);
  }
}
