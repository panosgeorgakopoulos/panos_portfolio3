// Entry for the static pages (/privacy/ and the GitHub Pages 404): shared look, consent, and analytics.
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/jetbrains-mono';
import '../styles.css';
import './subpage.css';
import { openCookieSettings, startAnalytics, track, type PageType } from '../lib/analytics';

const page = (document.body.dataset.page || 'privacy') as PageType;

document.querySelectorAll('[data-cookie-settings]').forEach(el => el.addEventListener('click', openCookieSettings));
document.querySelectorAll('[data-year]').forEach(el => { el.textContent = String(new Date().getFullYear()); });

if (page === 'not_found') {
  let referrer = '(direct)';
  try { if (document.referrer) referrer = new URL(document.referrer).hostname; } catch { /* malformed referrer */ }
  // Path only: a query string could carry anything.
  track('page_not_found', { missing_path: location.pathname.slice(0, 100), referrer_host: referrer });
}

startAnalytics(page);
