import fs from 'fs';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { CLARITY_PROJECT_ID } from './lib/analytics/config';
import { STORAGE_ITEMS, type Category } from './lib/analytics/cookies';

// GitHub Pages cannot send headers, so the policy ships as a <meta> tag (frame-ancestors and
// reporting are unavailable there). Origins follow the analytics config: Clarity's are only
// allowed once a Clarity project ID is set. Google's list is the one Google documents for GA4
// with Google signals; google.gr covers the audience pings for Greek visitors.
function contentSecurityPolicy(card: boolean): string {
  // the greeting card: no analytics, nothing from anywhere else
  if (card) return "default-src 'self'; img-src 'self' blob:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; upgrade-insecure-requests";
  const google = [
    'https://*.google-analytics.com',
    'https://*.analytics.google.com',
    'https://*.googletagmanager.com',
    'https://*.g.doubleclick.net',
    'https://*.google.com',
    'https://*.google.gr',
  ];
  const clarity = CLARITY_PROJECT_ID ? ['https://*.clarity.ms', 'https://c.bing.com'] : [];
  const clarityScripts = CLARITY_PROJECT_ID ? ['https://www.clarity.ms', 'https://scripts.clarity.ms'] : [];
  return [
    "default-src 'self'",
    ["script-src 'self'", 'https://www.googletagmanager.com', ...clarityScripts].join(' '),
    "style-src 'self'",
    ["img-src 'self' blob:", ...google, ...clarity].join(' '),
    "font-src 'self'",
    ["connect-src 'self'", ...google, ...clarity].join(' '),
    "frame-src 'none'",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    'upgrade-insecure-requests',
  ].join('; ');
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const LABEL: Record<Category, string> = { necessary: 'Strictly necessary', analytics: 'Analytics (only with consent)', marketing: 'Marketing (only with consent)' };

// The privacy policy's storage table, rendered from the same list the consent banner uses.
function cookieTables(): string {
  return (Object.keys(LABEL) as Category[]).map(cat => {
    const rows = STORAGE_ITEMS.filter(i => i.category === cat)
      .map(i => `<tr><td>${esc(i.name)}</td><td>${esc(i.provider)}</td><td>${esc(i.expiry)}</td><td>${esc(i.purpose)}</td></tr>`).join('');
    return `<div class="cookie-group"><div class="table-wrap"><table class="cookie-table"><caption>${LABEL[cat]}</caption>` +
      `<thead><tr><th scope="col">Name</th><th scope="col">Set by</th><th scope="col">Expires</th><th scope="col">Purpose</th></tr></thead>` +
      `<tbody>${rows}</tbody></table></div></div>`;
  }).join('\n');
}

const privacyHtml = (): Plugin => ({
  name: 'privacy-html',
  transformIndexHtml: html => html.replace('<!--cookie-table-->', cookieTables()),
});

const csp = (): Plugin => ({
  name: 'csp-meta',
  apply: 'build', // the dev server's HMR client relies on inline scripts
  transformIndexHtml: (html, ctx) => html.replace(
    '<meta charset="UTF-8" />',
    `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy(ctx.path.startsWith('/2027/'))}" />`,
  ),
});

// The greeting card (temporary, see xmas/README.md): links to its first address, /card/, open the same page.
const card = (): Plugin => ({
  name: 'greeting-card',
  closeBundle() {
    const from = path.resolve(__dirname, 'dist/2027/index.html'), to = path.resolve(__dirname, 'dist/card');
    if (!fs.existsSync(from)) return;
    fs.mkdirSync(to, { recursive: true }); fs.copyFileSync(from, path.join(to, 'index.html'));
  },
});

export default defineConfig({
  base: '/',
  plugins: [react(), privacyHtml(), card(), csp()],
  build: {
    // three.js ships in its own lazily loaded chunk for the 3D hero.
    chunkSizeWarningLimit: 650,
    // Fonts stay files: an inlined data: font would need `font-src data:` in the CSP.
    assetsInlineLimit: (file: string) => (/\.woff2?$/.test(file) ? false : undefined),
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, 'index.html'),
        privacy: path.resolve(__dirname, 'privacy/index.html'),
        notFound: path.resolve(__dirname, '404.html'),
        card: path.resolve(__dirname, '2027/index.html'),
      },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    }
  }
});
