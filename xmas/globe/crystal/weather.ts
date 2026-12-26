// Each letter of a name is one stage of weather. Vowels calm the air (facets spread),
// consonants sharpen it (arms throw branches). Same name, same crystal, always.
import { Crystal, type Air } from './gg.ts';

const air = (rho: number, beta: number, alpha: number, theta: number, kappa: number, mu: number, gamma: number): Air =>
  ({ rho, beta, alpha, theta, kappa, mu, gamma });

type Regime = { air: Air; temp: number; humidity: number; kind: 'calm' | 'sharp' };
const calm = (a: Air, temp: number, humidity: number): Regime => ({ air: a, temp, humidity, kind: 'calm' });
const sharp = (a: Air, temp: number, humidity: number): Regime => ({ air: a, temp, humidity, kind: 'sharp' });

const CALM: Regime[] = [
  calm(air(.9, 2.8, .6, .02, .05, .015, .0001), -10, 108),       // full plate
  calm(air(.55, 2.3, .5, .02, .004, .02, .0002), -11, 104),      // notched plate
  calm(air(.5, 1.5, .03, .055, .001, .09, .00003), -18, 103),    // sectors
  calm(air(.55, 2.1, .2, .02, .003, .025, .0001), -12, 102),     // stepped sectors
  calm(air(.65, 2.35, .03, .0145, .0052, .019, .00009), -13, 109), // broad ridged arms
  calm(air(.75, 2.5, .6, .02, .005, .015, .0005), -17, 110),     // wide facets
  calm(air(.55, 1.65, .15, .02, .002, .04, .0002), -19, 106),    // blades
];
const SHARP: Regime[] = [
  sharp(air(.635, 1.6, .4, .025, .0025, .015, .0005), -15, 124), // fern
  sharp(air(.58, 2.05, .03, .022, .003, .044, .00006), -14, 112), // broad side branches
  sharp(air(.45, 1.88, .058, .009, .0047, .027, .00015), -16, 113), // fine dendrite
  sharp(air(.55, 1.62, .42, .013, .0042, .077, .00006), -5, 109), // heavy arms
  sharp(air(.58, 1.96, .03, .025, .0043, .033, .00016), -14, 118), // feathers
  sharp(air(.6, 1.92, .044, .014, .0042, .012, .00007), -15, 115), // long branches
  sharp(air(.54, 2.13, .58, .02, .0039, .017, .0002), -16, 121),  // comb
  sharp(air(.66, 1.75, .2, .026, .0015, .015, .0005), -15, 126),  // open stellar
  sharp(air(.64, 1.68, .075, .034, .0012, .031, .00018), -13, 122), // dense stellar
];

const VOWELS = 'aeiouyαεηιουω';
export const fold = (ch: string) => ch.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace('ς', 'σ');

export function lettersOf(name: string) {
  const all = Array.from(name.normalize('NFC')).filter((c) => /\p{L}/u.test(c));
  return all.length ? all.slice(0, 40) : ['x'];
}

export function weatherFor(letter: string): Regime {
  const c = fold(letter)[0] ?? 'x';
  const vowel = VOWELS.includes(c);
  const set = vowel ? CALM : SHARP;
  const code = c.codePointAt(0)!;
  const i = vowel ? Math.max(0, VOWELS.indexOf(c)) : code >= 0x3b1 ? (code - 0x3b1) * 2 + 1 : code;
  return set[i % set.length];
}

export const RADIUS = 164;          // finished crystal, in cells
export const GRID = 184;
/** Radius the crystal has reached when letter i of n is done. */
export const bandEnd = (i: number, n: number) => Math.round(RADIUS * Math.pow((i + 1) / n, n < 5 ? 1 : .84));

// two numbers in [-1, 1] that belong to this name alone, one pair per letter
function drift(key: string): [number, number] {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return [((h & 0xffff) / 0xffff) * 2 - 1, ((h >>> 16) / 0xffff) * 2 - 1];
}

/**
 * The air for letter i: its own weather, nudged by the day this particular name makes (so Maria and Marie
 * differ from the first flake of frost). In a long name a letter's band is only a few cells wide, too
 * narrow to shape anything alone, so there it shares the air with its neighbours.
 */
export function airFor(letters: string[], i: number): Air {
  const n = letters.length, group = Math.max(1, Math.ceil(n / 8)), first = i - (i % group);
  const mates = letters.slice(first, first + group).map((l) => weatherFor(l).air);
  const own = weatherFor(letters[i]).air;
  const [u, v] = drift(`${letters.map(fold).join('')}:${first}`);
  const mix = (k: keyof Air) => (group === 1 ? own[k] : .4 * own[k] + .6 * mates.reduce((s, a) => s + a[k], 0) / mates.length);
  return {
    rho: mix('rho') * (1 + .09 * u), beta: Math.max(1.3, mix('beta') * (1 + .11 * v)), alpha: mix('alpha'),
    theta: mix('theta'), kappa: mix('kappa'), mu: mix('mu'), gamma: mix('gamma'),
  };
}

/** Grow letter by letter. Calls `done` after each with the step range it took. */
export function grow(name: string, done?: (cr: Crystal, i: number, from: number, to: number) => void) {
  const letters = lettersOf(name), n = letters.length;
  const cr = new Crystal(GRID);
  cr.seed(airFor(letters, 0));
  letters.forEach((_, i) => {
    let a = airFor(letters, i);
    cr.setAir(a);
    // one or two letters would leave a bare plate: toward evening the air turns damp and the corners branch
    let dusk = n <= 3 && i === n - 1 ? RADIUS * .6 : Infinity;
    const from = cr.step, target = bandEnd(i, n);
    let stall = 0, last = cr.radius;
    while (cr.radius < target && cr.step - from < 30000) {
      if (cr.radius >= dusk) { a = { ...SHARP[[0, 2, 5, 8][letters.join('').codePointAt(n - 1)! % 4]].air }; cr.setAir(a); dusk = Infinity; }
      cr.run(50, a);
      stall = cr.radius > last ? 0 : stall + 50;
      last = cr.radius;
      // slow air: the humidity creeps up until the crystal moves again
      if (stall >= 600) { a = { ...a, rho: a.rho * 1.07, beta: Math.max(1.3, a.beta * .97) }; cr.setAir(a); stall = 0; }
    }
    done?.(cr, i, from, cr.step);
  });
  return cr;
}
