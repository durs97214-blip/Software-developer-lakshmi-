import type { Language, NavId } from '../types';

export interface NavItemDef {
  id: NavId;
  group: 'studio' | 'design' | 'growth' | 'mobile' | 'clients';
  labelEn: string;
  labelTe: string;
}

export const NAV_ITEMS: NavItemDef[] = [
  { id: 'dashboard', group: 'studio', labelEn: 'Home Dashboard', labelTe: 'హోమ్ డాష్‌బోర్డ్' },
  { id: 'free-templates', group: 'studio', labelEn: 'Free Templates', labelTe: 'ఉచిత టెంప్లేట్‌లు' },
  { id: 'create', group: 'studio', labelEn: 'Create New Website', labelTe: 'కొత్త వెబ్‌సైట్ సృష్టించు' },
  { id: 'ai-generator', group: 'studio', labelEn: 'AI Website Generator', labelTe: 'AI వెబ్‌సైట్ జనరేటర్' },

  { id: 'live-editor', group: 'design', labelEn: 'Live Website Editor', labelTe: 'లైవ్ వెబ్‌సైట్ ఎడిటర్' },
  { id: 'code-editor', group: 'design', labelEn: 'HTML Code Editor', labelTe: 'HTML కోడ్ ఎడిటర్' },
  { id: 'projects', group: 'design', labelEn: 'My Projects', labelTe: 'నా ప్రాజెక్టులు' },
  { id: 'download', group: 'design', labelEn: 'Download Website', labelTe: 'వెబ్‌సైట్ డౌన్‌లోడ్' },

  { id: 'seo', group: 'growth', labelEn: 'SEO & Google Tools', labelTe: 'SEO & గూగుల్ టూల్స్' },
  { id: 'gbp', group: 'growth', labelEn: 'Google Business Profile', labelTe: 'గూగుల్ బిజినెస్ ప్రొఫైల్' },
  { id: 'hosting', group: 'growth', labelEn: 'Domain & Hosting', labelTe: 'డొమైన్ & హోస్టింగ్' },
  { id: 'ssl', group: 'growth', labelEn: 'SSL Certificate', labelTe: 'SSL సర్టిఫికేట్' },

  { id: 'android', group: 'mobile', labelEn: 'Android App Builder', labelTe: 'ఆండ్రాయిడ్ యాప్ బిల్డర్' },
  { id: 'play-store', group: 'mobile', labelEn: 'Play Store Assistant', labelTe: 'ప్లే స్టోర్ అసిస్టెంట్' },

  { id: 'customers', group: 'clients', labelEn: 'Customer Management', labelTe: 'కస్టమర్ మేనేజ్‌మెంట్' },
  { id: 'emails', group: 'clients', labelEn: 'Customer Email Dashboard', labelTe: 'కస్టమర్ ఈమెయిల్ డాష్‌బోర్డ్' },
  { id: 'settings', group: 'clients', labelEn: 'Settings & Language', labelTe: 'సెట్టింగ్‌లు & భాష' },
];

export const GROUP_LABELS: Record<NavItemDef['group'], { en: string; te: string }> = {
  studio: { en: 'Build Studio', te: 'నిర్మాణ స్టూడియో' },
  design: { en: 'Design & Code', te: 'డిజైన్ & కోడ్' },
  growth: { en: 'Search & Infrastructure', te: 'సెర్చ్ & హోస్టింగ్' },
  mobile: { en: 'Mobile Publishing', te: 'మొబైల్ యాప్స్' },
  clients: { en: 'Clients & System', te: 'క్లయింట్లు & సెట్టింగ్స్' },
};

export const UI_TEXT = {
  en: {
    signOut: 'Sign Out',
    newWebsite: 'New Website',
    saveChanges: 'Save Changes',
    downloadZip: 'Download ZIP',
    preview: 'Preview',
    edit: 'Edit',
    delete: 'Delete',
    duplicate: 'Duplicate',
    rename: 'Rename',
    publish: 'Mark Published',
    loading: 'Loading workspace...',
    searchProjects: 'Search projects...',
    totalWebsites: 'Total Websites',
    publishedWebsites: 'Published Websites',
    draftWebsites: 'Draft Websites',
    activeProjects: 'Active Projects',
    totalCustomers: 'Total Customers',
    connectedDomains: 'Connected Domains',
    sslVerified: 'SSL Verified',
    quickActions: 'Quick Actions',
    recentProjects: 'Recent Projects',
    analyticsTitle: 'Workspace Activity Overview',
  },
  te: {
    signOut: 'సైన్ అవుట్',
    newWebsite: 'కొత్త వెబ్‌సైట్',
    saveChanges: 'మార్పులు సేవ్ చేయండి',
    downloadZip: 'ZIP డౌన్‌లోడ్',
    preview: 'ప్రివ్యూ',
    edit: 'ఎడిట్',
    delete: 'తొలగించు',
    duplicate: 'కాపీ చేయి',
    rename: 'పేరు మార్చు',
    publish: 'ప్రచురించబడిందిగా గుర్తించు',
    loading: 'వర్క్‌స్పేస్ లోడ్ అవుతోంది...',
    searchProjects: 'ప్రాజెక్టులను వెతకండి...',
    totalWebsites: 'మొత్తం వెబ్‌సైట్‌లు',
    publishedWebsites: 'ప్రచురించిన వెబ్‌సైట్‌లు',
    draftWebsites: 'డ్రాఫ్ట్ వెబ్‌సైట్‌లు',
    activeProjects: 'చురుకైన ప్రాజెక్టులు',
    totalCustomers: 'మొత్తం కస్టమర్లు',
    connectedDomains: 'అనుసంధానిత డొమైన్లు',
    sslVerified: 'SSL ధృవీకరణ',
    quickActions: 'త్వరిత చర్యలు',
    recentProjects: 'ఇటీవలి ప్రాజెక్టులు',
    analyticsTitle: 'వర్క్‌స్పేస్ కార్యకలాపాల సారాంశం',
  },
};

export function navLabel(id: NavId, lang: Language): string {
  const item = NAV_ITEMS.find((n) => n.id === id);
  return item ? (lang === 'te' ? item.labelTe : item.labelEn) : id;
}
