#!/usr/bin/env node
// Prints a personal Christmas card link for each name:   npm run card -- Maria Γιώργο "Anna Maria"
// Write Greek names the way you would address the person (Γιώργο, not Γιώργος): the card then speaks Greek.
const names = process.argv.slice(2);
if (!names.length) { console.error('usage: npm run card -- <name> ["Name Surname" ...]'); process.exit(1); }
for (const raw of names) {
  const name = raw.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (name.length > 40 || !/^\p{L}[\p{L}\p{M} '’&,-]*$/u.test(name)) { console.error(`${raw}: skipped, use letters only (40 at most)`); process.exitCode = 1; continue; }
  console.log(`${name}\thttps://panosgeorgakopoulos.gr/card/#${encodeURIComponent(name.replace(/-/g, '--').replace(/ /g, '-')).replace(/'/g, '%27')}`);
}
