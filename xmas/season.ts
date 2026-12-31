// Temporary holiday theme. Everything lives in xmas/ and public/xmas/; see xmas/README.md to remove it.
import { useSyncExternalStore } from 'react';
import { IN_SEASON } from './names';
export { greeting, IN_SEASON, still } from './names';

const OFF_KEY = 'xmas_off';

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

/** The card lives on a page of its own, /2027/. An older address of it, /#for-Maria, is sent there before the site draws anything. */
export function forwardCard(): boolean {
  if (!location.hash.startsWith('#for-')) return false;
  if (!IN_SEASON) { history.replaceState(history.state, '', location.pathname + location.search); return false; } // no card any more, and no name left for analytics to read
  location.replace('/2027/#' + location.hash.slice(5));
  return true;
}
