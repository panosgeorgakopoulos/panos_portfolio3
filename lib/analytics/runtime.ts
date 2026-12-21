// Loaded lazily by ./index. Order matters and is the whole point of this file:
//   1. owner switches (?internal, ?ga_debug) are read and stripped from the URL
//   2. Consent Mode v2 defaults: everything denied
//   3. gtag.js requested (advanced mode only)
//   4. the stored choice, if any, is applied (consent update) …
//   5. … before gtag('config') sends the page_view
// No cookie is written by gtag until analytics_storage is granted.
import { CLARITY_PROJECT_ID, CONSENT_MODE, GA_MEASUREMENT_ID, STORAGE } from './config';
import { clearPatterns } from './cookies';
import { setSink, track, type EventMap, type EventName, type Granted, type PageType } from './index';
import { startConsent, showPreferences as openPrefs, type ConsentState } from './consent';
import { startAutotrack } from './autotrack';
import { startVitals } from './vitals';

type Fn = (...args: unknown[]) => void;
declare global {
  interface Window {
    dataLayer: unknown[];
    clarity?: Fn & { q?: unknown[] };
  }
}

// gtag.js only accepts the Arguments object, not an array.
function gtag(..._args: unknown[]): void {
  // eslint-disable-next-line prefer-rest-params
  window.dataLayer.push(arguments);
}

const g = (b: boolean): Granted => (b ? 'granted' : 'denied');
const googleConsent = ({ analytics, marketing }: ConsentState) => ({
  analytics_storage: g(analytics),
  ad_storage: g(marketing),
  ad_user_data: g(marketing),
  ad_personalization: g(marketing),
});

/** Clarity only answers to these: keep its replay list filterable without duplicating GA. */
const CLARITY_EVENTS = new Set<EventName>(['contact_intent', 'ask_question', 'demo_interact', 'select_content', 'page_not_found']);

const state = {
  page: 'home' as PageType,
  consent: { analytics: false, marketing: false } as ConsentState,
  internal: false,
  debug: false,
  gaLoaded: false,
  gaReady: false,
  clarityLoaded: false,
  firstTouch: {} as Record<string, string>,
};
const beforeConfig: [string, Record<string, unknown>][] = [];
let booting: Promise<void> | null = null;

// ---------- owner switches ----------

const safe = <T>(fn: () => T, fallback: T): T => { try { return fn(); } catch { return fallback; } };

function readSwitches() {
  const url = new URL(location.href);
  const p = url.searchParams;
  if (p.has('internal')) {
    const on = p.get('internal') !== '0';
    safe(() => (on ? localStorage.setItem(STORAGE.internal, '1') : localStorage.removeItem(STORAGE.internal)), undefined);
    p.delete('internal');
  }
  if (p.has('ga_debug')) {
    const on = p.get('ga_debug') !== '0';
    safe(() => (on ? sessionStorage.setItem(STORAGE.debug, '1') : sessionStorage.removeItem(STORAGE.debug)), undefined);
    p.delete('ga_debug');
  }
  if (url.href !== location.href) history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  state.internal = safe(() => localStorage.getItem(STORAGE.internal) === '1', false);
  state.debug = safe(() => sessionStorage.getItem(STORAGE.debug) === '1', false);
}

// ---------- first-touch attribution ----------

const UTM = ['source', 'medium', 'campaign', 'content', 'term'] as const;

function computeFirstTouch(): Record<string, string> {
  const stored = safe(() => sessionStorage.getItem(STORAGE.firstTouch), null);
  if (stored) { const parsed = safe(() => JSON.parse(stored) as Record<string, string>, null); if (parsed) return parsed; }

  const p = new URLSearchParams(location.search);
  const ref = safe(() => (document.referrer ? new URL(document.referrer).hostname : ''), '');
  const external = ref !== '' && ref !== location.hostname;
  const t: Record<string, string> = {};
  if (UTM.some(k => p.get(`utm_${k}`))) {
    for (const k of UTM) { const v = p.get(`utm_${k}`); if (v) t[`ft_${k}`] = v.slice(0, 100); }
  } else if (external) {
    t.ft_source = ref; t.ft_medium = 'referral';
  } else {
    t.ft_source = '(direct)'; t.ft_medium = '(none)';
  }
  if (external) t.ft_referrer = ref;
  return t;
}

// Session storage is only written with analytics consent; until then the values live in memory.
function persistFirstTouch(on: boolean) {
  safe(() => (on ? sessionStorage.setItem(STORAGE.firstTouch, JSON.stringify(state.firstTouch)) : sessionStorage.removeItem(STORAGE.firstTouch)), undefined);
}

// ---------- Google Analytics ----------

function loadGtag() {
  if (state.gaLoaded) return;
  state.gaLoaded = true;
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`;
  document.head.appendChild(s);
}

function configureGtag() {
  if (state.gaReady) return;
  loadGtag();
  // Page-wide params go in the config call: GA4 attaches config params to every event from this tag
  // (page_view included). A gtag('set', {...}) of custom keys is not sent to GA4, so it is not used here.
  gtag('js', new Date());
  gtag('config', GA_MEASUREMENT_ID, {
    page_type: state.page,
    ...state.firstTouch,
    ...(state.internal ? { traffic_type: 'internal' } : {}),
    ...(state.debug ? { debug_mode: true } : {}),
  });
  state.gaReady = true;
  for (const [name, params] of beforeConfig.splice(0)) gtag('event', name, params);
}

// ---------- Microsoft Clarity ----------

function clarity(...args: unknown[]) {
  window.clarity?.(...args);
}

function loadClarity() {
  if (!CLARITY_PROJECT_ID || state.clarityLoaded) return;
  state.clarityLoaded = true;
  // The official queue stub, minus the inline <script>, which the CSP forbids.
  window.clarity = window.clarity || Object.assign(function (this: unknown) {
    // eslint-disable-next-line prefer-rest-params
    (window.clarity!.q = window.clarity!.q || []).push(arguments);
  }, { q: [] as unknown[] });
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.clarity.ms/tag/${encodeURIComponent(CLARITY_PROJECT_ID)}`;
  document.head.appendChild(s);
  clarity('consentv2', { ad_Storage: g(state.consent.marketing), analytics_Storage: 'granted' });
  clarity('set', 'page_type', state.page);
  if (state.internal) clarity('set', 'traffic_type', 'internal');
  for (const k of ['ft_source', 'ft_medium', 'ft_campaign', 'ft_content'] as const) {
    if (state.firstTouch[k]) clarity('set', k, state.firstTouch[k]);
  }
}

// ---------- cookie clean-up ----------

function eraseCookies(patterns: RegExp[]) {
  const names = document.cookie.split(';').map(c => c.split('=')[0].trim()).filter(Boolean);
  const host = location.hostname;
  const parts = host.split('.');
  const domains = ['', host, `.${host}`];
  for (let i = 1; i < parts.length - 1; i++) domains.push(`.${parts.slice(i).join('.')}`);
  for (const name of names) {
    if (!patterns.some(p => p.test(name))) continue;
    for (const d of domains) {
      document.cookie = `${name}=; Max-Age=0; Path=/${d ? `; Domain=${d}` : ''}; SameSite=Lax`;
    }
  }
}

// ---------- consent ----------

function apply(s: ConsentState) {
  state.consent = s;
  gtag('consent', 'update', googleConsent(s));
  gtag('set', 'ads_data_redaction', !s.marketing);
  persistFirstTouch(s.analytics);
  if (s.analytics) {
    if (CONSENT_MODE === 'basic') configureGtag();
    loadClarity();
  }
  if (state.clarityLoaded) clarity('consentv2', { ad_Storage: g(s.marketing), analytics_Storage: g(s.analytics) });
}

function onChange(s: ConsentState, prev: ConsentState) {
  apply(s);
  if (prev.analytics && !s.analytics) eraseCookies(clearPatterns('analytics'));
  if (prev.marketing && !s.marketing) eraseCookies(clearPatterns('marketing'));
  track('consent_update', { consent_analytics: g(s.analytics), consent_marketing: g(s.marketing), consent_trigger: 'change' });

  if (prev.analytics && !s.analytics && state.clarityLoaded) {
    // Clarity cannot be unloaded: tell it to forget this browser (its cookies are already erased above), then start a clean page.
    clarity('consent', false);
    setTimeout(() => location.reload(), 300);
  }
}

// ---------- events ----------

function clean(params: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === '') continue;
    out[k] = typeof v === 'string' ? v.slice(0, 100) : v;
  }
  return out;
}

function sink<K extends EventName>(name: K, params: EventMap[K]) {
  const p = clean(params as Record<string, unknown>);
  if (state.gaReady) gtag('event', name, p);
  // Basic mode without consent: held in memory, sent only if the visitor accepts on this page.
  else if (beforeConfig.length < 60) beforeConfig.push([name, p]);
  if (state.clarityLoaded && CLARITY_EVENTS.has(name)) clarity('event', name);
}

// ---------- boot ----------

/** Starts everything once; later calls (e.g. an early "Cookie settings" click) wait for the same boot. */
export function init(page: PageType): Promise<void> {
  return (booting ??= boot(page));
}

async function boot(page: PageType): Promise<void> {
  state.page = page;

  readSwitches();
  state.firstTouch = computeFirstTouch();

  window.dataLayer = window.dataLayer || [];
  gtag('consent', 'default', {
    analytics_storage: 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    functionality_storage: 'granted',
    security_storage: 'granted',
    wait_for_update: 500,
  });
  gtag('set', 'ads_data_redaction', true);
  if (CONSENT_MODE === 'advanced') loadGtag();

  try {
    await startConsent({
      onConsent: (s, first) => {
        apply(s);
        if (first) track('consent_update', { consent_analytics: g(s.analytics), consent_marketing: g(s.marketing), consent_trigger: 'first' });
      },
      onChange,
    });
  } finally {
    if (CONSENT_MODE === 'advanced') configureGtag();
    setSink(sink);
    startAutotrack(page);
    startVitals();
  }
}

export const showPreferences = () => openPrefs();
