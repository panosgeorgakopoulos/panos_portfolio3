#!/usr/bin/env node
// Prints a tagged link to the site, so each application/CV can carry its own URL and show up in GA4.
//
//   npm run utm -- --source revolut --campaign grad-2027
//   npm run utm -- --source revolut --campaign grad-2027 --content cv-pdf --medium application --path /
//
// In GA4: Reports → Acquisition → Traffic acquisition, dimension "Session source / medium" or "Session campaign".
// The same values arrive on every event as ft_source / ft_campaign / ft_content (see ANALYTICS.md).

const SITE = 'https://panosgeorgakopoulos.gr';
const DEFAULTS = { medium: 'application', content: 'cv', path: '/' };
const FIELDS = ['source', 'medium', 'campaign', 'content', 'term', 'path'];

function usage(msg) {
  if (msg) console.error(`error: ${msg}\n`);
  console.error(`usage: npm run utm -- --source <company> --campaign <role-or-round> [--medium ${DEFAULTS.medium}] [--content ${DEFAULTS.content}] [--term <x>] [--path /]

  --source    who receives the link, e.g. revolut, workable, ycombinator   (required)
  --campaign  which application, e.g. grad-2027, backend-intern            (required)
  --medium    how it travels: application, email, linkedin, referral      (default: ${DEFAULTS.medium})
  --content   where the link sits: cv, cover-letter, email-signature     (default: ${DEFAULTS.content})
  --term      optional extra label
  --path      page to land on                                             (default: /)`);
  process.exit(msg ? 1 : 0);
}

const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '-h' || a === '--help') usage();
  const m = /^--([a-z]+)(?:=(.*))?$/.exec(a);
  if (!m || !FIELDS.includes(m[1])) usage(`unknown argument "${a}"`);
  const value = m[2] ?? argv[++i];
  if (value === undefined || value.startsWith('--')) usage(`--${m[1]} needs a value`);
  args[m[1]] = value;
}

// Lowercase, hyphenated, ASCII: GA4 treats "Revolut" and "revolut" as different sources.
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
  .replace(/[^a-z0-9._-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');

const v = { ...DEFAULTS, ...args };
for (const k of ['source', 'campaign']) if (!v[k]) usage(`--${k} is required`);

const url = new URL(v.path.startsWith('/') ? v.path : `/${v.path}`, SITE);
for (const k of ['source', 'medium', 'campaign', 'content', 'term']) {
  if (!v[k]) continue;
  const n = norm(v[k]);
  if (!n) usage(`--${k} "${v[k]}" is empty once normalised`);
  url.searchParams.set(`utm_${k}`, n);
}

console.log(url.toString());
