// What the card page needs to know, without React: the season, the wish of the day and the names in a link.
const START = Date.parse('2026-12-01T00:00:00+02:00');
const END = Date.parse('2027-01-07T00:00:00+02:00'); // Epiphany (6 January) is the last day, Athens time
export const IN_SEASON = Date.now() >= START && Date.now() < END;

export const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The right wish for the day a card or gift is opened. */
export function greeting(greek = false): string {
  const now = Date.now();
  if (now >= Date.parse('2026-12-31T00:00:00+02:00')) return greek ? 'Καλή χρονιά' : 'Happy New Year';
  if (now >= Date.parse('2026-12-27T00:00:00+02:00')) return greek ? 'Καλές γιορτές' : 'Happy holidays';
  return greek ? 'Καλά Χριστούγεννα' : 'Merry Christmas';
}

// ---------- personal links: /2027/#Maria, or /2027/#Nikos~Maria once Maria has passed it on ----------
// The name sits in the URL fragment, which browsers never send to a server, and the card page has no analytics on it.
export type CardFor = { name: string; from: string }; // empty: a card without a name, a card from Panos himself

/** Names only: letters, spaces and a little punctuation, so links can't carry other messages. */
function cleanName(raw: string): string {
  const s = raw.normalize('NFC').replace(/\s+/g, ' ').trim();
  return s.length <= 40 && /^\p{L}[\p{L}\p{M} '’&,-]*$/u.test(s) ? s : '';
}
/** In a link '-' is a space and '--' a real hyphen. */
function parseName(raw: string): string {
  let s: string;
  try { s = decodeURIComponent(raw); } catch { return ''; }
  return cleanName(s.replace(/--/g, '\u0000').replace(/[-_+]/g, ' ').replace(/\u0000/g, '-'));
}
const inLink = (name: string) => encodeURIComponent(name.replace(/-/g, '--').replace(/ /g, '-')).replace(/'/g, '%27');
/** The link of a card passed on, /2027/#Nikos~Maria: for Nikos, signed by Maria. Null if either is not a name. */
export function cardLink(to: string, from: string): string | null {
  const a = cleanName(to), b = cleanName(from);
  return a && b ? `${location.origin}/2027/#${inLink(a)}~${inLink(b)}` : null;
}
/** Who the card is for and from, out of the address. */
export function readLink(hash: string): CardFor {
  const [to, by = ''] = hash.replace(/^#(for-)?/, '').replace(/%7E/gi, '~').split('~');
  return { name: parseName(to), from: parseName(by) };
}
