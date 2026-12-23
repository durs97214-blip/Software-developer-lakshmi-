import JSZip from 'jszip';
import type { Project, AndroidAppConfig } from '../types';

export function buildStandaloneDocument(project: Pick<Project, 'name' | 'html' | 'css' | 'js' | 'seoTitle' | 'seoDescription' | 'seoKeywords'>): string {
  const title = (project.seoTitle || project.name || 'Website').replace(/[<>]/g, '');
  const desc = (project.seoDescription || `${project.name} — built with Software Developer Lakshmi`).replace(/"/g, '&quot;');
  const keywords = (project.seoKeywords || '').replace(/"/g, '&quot;');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <meta name="description" content="${desc}" />
  ${keywords ? `<meta name="keywords" content="${keywords}" />` : ''}
  <link rel="stylesheet" href="styles.css" />
</head>
<body>
${project.html || ''}
<script src="script.js"></script>
</body>
</html>`;
}

export function buildSrcDocPreview(html: string, css: string, js: string, title = 'Preview'): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title.replace(/[<>]/g, '')}</title>
  <style>${css || ''}</style>
</head>
<body>
${html || ''}
<script>try{${js || ''}}catch(e){console.error(e);}</script>
</body>
</html>`;
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function safeHttpBase(baseUrl: string): string {
  const trimmed = (baseUrl || '').trim();
  try {
    const parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString().replace(/\/+$/, '');
    }
  } catch {
    // fallback below
  }
  return 'https://example.com';
}

export function generateSitemapXml(baseUrl: string, pages: string[]): string {
  const cleanBase = safeHttpBase(baseUrl);
  const today = new Date().toISOString().split('T')[0];
  const paths = ['/', ...pages.filter((p) => p.toLowerCase() !== 'home').map((p) => `/#${p.toLowerCase().replace(/[^a-z0-9]/g, '-')}`)];
  const urls = paths
    .map(
      (p) => `  <url>\n    <loc>${escapeXml(cleanBase + p)}</loc>\n    <lastmod>${today}</lastmod>\n    <priority>${p === '/' ? '1.0' : '0.8'}</priority>\n  </url>`
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`;
}

export function generateRobotsTxt(baseUrl: string): string {
  const cleanBase = safeHttpBase(baseUrl);
  return `User-agent: *\nAllow: /\nSitemap: ${cleanBase}/sitemap.xml\n`;
}

export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadTextFile(content: string, filename: string, mime = 'text/plain;charset=utf-8') {
  triggerDownload(new Blob([content], { type: mime }), filename);
}

export async function downloadProjectZip(project: Project) {
  const zip = new JSZip();
  const slug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'website';
  const indexHtml = buildStandaloneDocument(project);
  zip.file('index.html', indexHtml);
  zip.file('styles.css', project.css || '');
  zip.file('script.js', project.js || '');
  zip.file('sitemap.xml', generateSitemapXml(project.liveUrl || 'https://example.com', project.pages || []));
  zip.file('robots.txt', generateRobotsTxt(project.liveUrl || 'https://example.com'));
  zip.file(
    'README.md',
    `# ${project.name}\n\nGenerated with Software Developer Lakshmi.\n\n## Files\n- index.html\n- styles.css\n- script.js\n- sitemap.xml\n- robots.txt\n\n## Deployment\nUpload these files to Cloudflare Pages, Netlify, Vercel, or Firebase Hosting.\n`
  );
  const blob = await zip.generateAsync({ type: 'blob' });
  triggerDownload(blob, `${slug}.zip`);
}

export async function downloadAndroidStarterZip(config: Omit<AndroidAppConfig, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) {
  const zip = new JSZip();
  const pkgPath = (config.packageName || 'com.lakshmi.webapp').replace(/[^a-zA-Z0-9.]/g, '');
  const dirPath = `app/src/main/java/${pkgPath.replace(/\./g, '/')}`;

  zip.file(
    'README.md',
    `# ${config.appName} — Android Studio WebView Starter\n\nPackage: ${pkgPath}\nVersion: ${config.versionName} (${config.versionCode})\n\n## Build Real APK / AAB\nOpen this folder in Android Studio or run Gradle on your build machine:\n\`\`\`bash\n./gradlew assembleRelease\n./gradlew bundleRelease\n\`\`\`\nConfigure your keystore in app/build.gradle before uploading the signed AAB to Google Play Console.\n`
  );
  const safeAppName = escapeXml((config.appName || 'MyApp').replace(/[\r\n"\\]/g, ''));
  const safeStartUrl = safeHttpBase(config.startUrl || 'https://example.com').replace(/["\\$\r\n]/g, '');
  zip.file(
    'settings.gradle',
    `rootProject.name = "${safeAppName}"\ninclude ':app'\n`
  );
  zip.file(
    'app/build.gradle',
    `plugins {\n  id 'com.android.application'\n  id 'org.jetbrains.kotlin.android'\n}\n\nandroid {\n  namespace '${pkgPath}'\n  compileSdk 35\n\n  defaultConfig {\n    applicationId '${pkgPath}'\n    minSdk 24\n    targetSdk 35\n    versionCode ${Math.max(1, Math.floor(Number(config.versionCode) || 1))}\n    versionName '${(config.versionName || '1.0.0').replace(/[^a-zA-Z0-9.\-_]/g, '')}'\n  }\n}\n`
  );
  zip.file(
    'app/src/main/AndroidManifest.xml',
    `<?xml version="1.0" encoding="utf-8"?>\n<manifest xmlns:android="http://schemas.android.com/apk/res/android">\n  <uses-permission android:name="android.permission.INTERNET" />\n  <application\n    android:label="${safeAppName}"\n    android:usesCleartextTraffic="false">\n    <activity android:name=".MainActivity" android:exported="true">\n      <intent-filter>\n        <action android:name="android.intent.action.MAIN" />\n        <category android:name="android.intent.category.LAUNCHER" />\n      </intent-filter>\n    </activity>\n  </application>\n</manifest>\n`
  );
  zip.file(
    `${dirPath}/MainActivity.kt`,
    `package ${pkgPath}\n\nimport android.os.Bundle\nimport android.webkit.WebView\nimport android.webkit.WebViewClient\nimport androidx.appcompat.app.AppCompatActivity\n\nclass MainActivity : AppCompatActivity() {\n  override fun onCreate(savedInstanceState: Bundle?) {\n    super.onCreate(savedInstanceState)\n    val webView = WebView(this)\n    webView.settings.javaScriptEnabled = true\n    webView.settings.domStorageEnabled = true\n    webView.webViewClient = WebViewClient()\n    webView.loadUrl("${safeStartUrl}")\n    setContentView(webView)\n  }\n}\n`
  );
  zip.file(
    'app/src/main/res/values/colors.xml',
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n  <color name="brand_primary">${config.primaryColor}</color>\n  <color name="splash_bg">#0a0612</color>\n</resources>\n`
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  const slug = config.appName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'android-starter';
  triggerDownload(blob, `${slug}-android-starter.zip`);
}
