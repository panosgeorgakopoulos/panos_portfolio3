// Temporary holiday theme. Everything lives in xmas/ and public/xmas/; see xmas/README.md to remove it.
import { useSyncExternalStore } from 'react';

const START = Date.parse('2026-12-01T00:00:00+02:00');
const END = Date.parse('2027-01-07T00:00:00+02:00'); // Epiphany (6 January) is the last day, Athens time
const OFF_KEY = 'xmas_off';

export const IN_SEASON = Date.now() >= START && Date.now() < END;

// ---------- on/off switch ----------

const readOff = () => { try { return localStorage.getItem(OFF_KEY) === '1'; } catch { return false; } };
let on = IN_SEASON && !readOff();
const subs = new Set<() => void>();
const paint = () => document.documentElement.classList.toggle('xmas', on);
if (typeof document !== 'undefined') paint();

export function setXmas(v: boolean) {
  on = IN_SEASON && v;
  try { if (v) localStorage.removeItem(OFF_KEY); else localStorage.setItem(OFF_KEY, '1'); } catch { /* storage blocked: lasts for this page view */ }
  paint();
  subs.forEach(f => f());
}
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const useXmas = () => useSyncExternalStore(subscribe, () => on);

export const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The right wish for the day a card or gift is opened. */
export function greeting(greek = false): string {
  const now = Date.now();
  if (now >= Date.parse('2027-01-01T00:00:00+02:00')) return greek ? 'Καλή χρονιά' : 'Happy New Year';
  if (now >= Date.parse('2026-12-27T00:00:00+02:00')) return greek ? 'Καλές γιορτές' : 'Happy holidays';
  return greek ? 'Καλά Χριστούγεννα' : 'Merry Christmas';
}

// ---------- personal card links: /card/#Maria ----------
// The name sits in the URL fragment, which browsers never send to a server. /card/ only carries the festive link
// preview and forwards to /#for-Maria. The name is then moved to history.state before analytics loads, so it never
// reaches Google Analytics or Clarity through the page address.

const PREFIX = '#for-';
let card: string | null = null; // '' is a card without a name

/** '-' is a space and '--' a real hyphen. Names only: letters, spaces and a little punctuation, so links can't carry other messages. */
function parseName(raw: string): string {
  let s: string;
  try { s = decodeURIComponent(raw); } catch { return ''; }
  s = s.normalize('NFC').replace(/--/g, '\u0000').replace(/[-_+]/g, ' ').replace(/\u0000/g, '-').replace(/\s+/g, ' ').trim();
  return s.length <= 40 && /^\p{L}[\p{L}\p{M} '’&,-]*$/u.test(s) ? s : '';
}

/** Takes the name out of the address bar. Runs on load and when a card link is opened in an already open tab. */
export function captureCard(): void {
  if (location.hash.startsWith(PREFIX)) {
    const xmasCard = parseName(location.hash.slice(PREFIX.length));
    history.replaceState({ ...history.state, xmasCard }, '', location.pathname + location.search);
  }
  const c = (history.state as { xmasCard?: unknown } | null)?.xmasCard;
  card = IN_SEASON && typeof c === 'string' ? c : null;
  subs.forEach(f => f());
}
export function dismissCard(): void {
  const { xmasCard: _, ...rest } = (history.state ?? {}) as Record<string, unknown>;
  history.replaceState(rest, '');
  card = null;
  subs.forEach(f => f());
}
/** The page's own animations wait while a card is up, so the card has the device to itself. */
export const cardIsUp = () => card !== null;
export const useCard = () => useSyncExternalStore(subscribe, () => card);
