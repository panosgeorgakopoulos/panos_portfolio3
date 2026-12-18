// The one list of everything the site stores on a visitor's device.
// Rendered into the preferences modal and, at build time, into /privacy/.
import { CLARITY_PROJECT_ID, GA_MEASUREMENT_ID, STORAGE } from './config';

export type Category = 'necessary' | 'analytics' | 'marketing';

export interface StorageItem {
  name: string;
  /** Who sets it and where it lives. */
  provider: string;
  purpose: string;
  expiry: string;
  category: Category;
  /** Clarity rows are only shown once a Clarity project ID is configured. */
  service?: 'clarity';
  /** Regex used to delete the cookie when consent is withdrawn. Absent for storage this site cannot clear. */
  clear?: RegExp;
}

const GA_STREAM = GA_MEASUREMENT_ID.replace(/^G-/, '');

const ALL: StorageItem[] = [
  { name: 'cc_cookie', provider: 'This site (cookie)', purpose: 'Remembers your privacy choices so you are not asked again.', expiry: '6 months', category: 'necessary' },
  { name: STORAGE.internal, provider: 'This site (local storage)', purpose: 'Marks the site owner’s own devices so their visits are excluded from the statistics. Never set for visitors.', expiry: 'Until cleared', category: 'necessary' },
  { name: STORAGE.debug, provider: 'This site (session storage)', purpose: 'Owner-only switch that routes analytics events to the GA4 debugging view.', expiry: 'End of the browser session', category: 'necessary' },

  { name: '_ga', provider: 'Google Analytics (cookie)', purpose: 'A random ID that lets Google Analytics tell returning browsers from new ones.', expiry: '2 years', category: 'analytics', clear: /^_ga$/ },
  { name: `_ga_${GA_STREAM}`, provider: 'Google Analytics (cookie)', purpose: 'Keeps the current visit (session) together.', expiry: '2 years', category: 'analytics', clear: /^_ga_/ },
  { name: STORAGE.firstTouch, provider: 'This site (session storage)', purpose: 'Remembers which link or campaign brought you here, so it stays attributed if you open another page.', expiry: 'End of the browser session', category: 'analytics' },
  { name: '_clck', provider: 'Microsoft Clarity (cookie)', purpose: 'A random ID that connects visits from the same browser.', expiry: '1 year', category: 'analytics', service: 'clarity', clear: /^_clck$/ },
  { name: '_clsk', provider: 'Microsoft Clarity (cookie)', purpose: 'Joins the pages of one visit into a single session replay.', expiry: '1 day', category: 'analytics', service: 'clarity', clear: /^_clsk$/ },
  { name: 'CLID, MUID', provider: 'Microsoft Clarity (clarity.ms / bing.com)', purpose: 'Set by Microsoft on its own domain to recognise the browser across sites that use Clarity.', expiry: '1 year', category: 'analytics', service: 'clarity' },

  { name: '_gcl_*', provider: 'Google (cookie)', purpose: 'Only if the Google Analytics property is linked to Google Ads: attributes visits to ad clicks. No ads run on this site.', expiry: '90 days', category: 'marketing', clear: /^_gcl_/ },
];

export const STORAGE_ITEMS: StorageItem[] = ALL.filter(i => i.service !== 'clarity' || CLARITY_PROJECT_ID !== '');

/** Every item, Clarity included: the privacy policy describes Clarity whether or not it is switched on yet. */
export const STORAGE_ITEMS_ALL: StorageItem[] = ALL;

export const itemsFor = (c: Category, items = STORAGE_ITEMS) => items.filter(i => i.category === c);

export const clearPatterns = (c: Category) => itemsFor(c, ALL).flatMap(i => (i.clear ? [i.clear] : []));
