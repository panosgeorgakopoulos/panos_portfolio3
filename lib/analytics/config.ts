// Every analytics switch for the site lives here. See ANALYTICS.md.

/** GA4 measurement ID. */
export const GA_MEASUREMENT_ID = 'G-N97G96T3CN';

/**
 * Microsoft Clarity project ID (Clarity → Settings → Overview → Project ID).
 * Leave empty and Clarity is never loaded, listed as active, or contacted.
 */
export const CLARITY_PROJECT_ID: string = 'zv0d4n2rdq';

/**
 * 'advanced': gtag.js loads on every visit with all consent denied, so Google receives
 *   cookieless, identifier-free pings until (and unless) the visitor accepts. Enables
 *   GA4's behavioural/conversion modelling for visitors who decline.
 * 'basic': gtag.js is not loaded at all until analytics consent is given.
 */
export const CONSENT_MODE: 'advanced' | 'basic' = 'advanced';

/**
 * Bump when the categories or the processors change: every visitor is asked again.
 */
export const CONSENT_REVISION = 1;

/** Keys this site writes to localStorage / sessionStorage. Listed in the privacy policy. */
export const STORAGE = {
  /** localStorage, set by visiting ?internal=1, cleared by ?internal=0. Owner's own devices only. */
  internal: 'pg_internal',
  /** sessionStorage, set by visiting ?ga_debug=1: sends events to GA4 DebugView. */
  debug: 'pg_ga_debug',
  /** sessionStorage, only after analytics consent: first-touch campaign/referrer of this visit. */
  firstTouch: 'pg_first_touch',
} as const;

export const PRIVACY_PATH = '/privacy/';
export const CONTACT_EMAIL = 'pangegeorg@gmail.com';
