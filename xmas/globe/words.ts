// The wish as it is pressed into the snow: measured, broken into lines by hand-setting rules, and painted
// white on black as the ink mask the engine carves.
import latinUrl from './fonts/commissioner-latin-flar-normal.woff2';
import latinExtUrl from './fonts/commissioner-latin-ext-flar-normal.woff2';
import greekUrl from './fonts/commissioner-greek-flar-normal.woff2';

export type Wish = { hello: string; message: string; sign: string; greek: boolean };
export type Line = { text: string; x: number; y: number; size: number; weight: number }; // x centre, y baseline
export type Setting = { w: number; h: number; lines: Line[]; seal: { x: number; y: number; d: number }; size: number; top: number; bottom: number };

const FAMILY = 'Commissioner Snow';
let fonts: Promise<unknown> | null = null;
// Canvas text ignores font-variation-settings, so the flared cut is registered under its own name.
export function loadFonts() {
  return fonts ??= Promise.all([
    [latinUrl, 'U+0000-00FF, U+0131, U+0152-0153, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+2000-206F, U+2212'],
    [latinExtUrl, 'U+0100-02BA, U+1E00-1EFF'],
    [greekUrl, 'U+0370-03FF, U+1F00-1FFF'],
  ].map(async ([url, unicodeRange]) => {
    const f = new FontFace(FAMILY, `url("${url}")`, { weight: '100 900', unicodeRange, variationSettings: '"FLAR" 100' } as FontFaceDescriptors);
    (document.fonts as unknown as { add(f: FontFace): void }).add(await f.load());
  })).catch((e) => console.warn(e));
}

const probe = document.createElement('canvas').getContext('2d')!;
const font = (weight: number, size: number) => `${weight} ${size}px "${FAMILY}", sans-serif`;
const width = (text: string, weight: number, size: number) => { probe.font = font(weight, size); return probe.measureText(text).width; };

// words that should not be left hanging at the end of a line
const CLINGS = new Set(['a', 'an', 'and', 'the', 'of', 'to', 'you', 'i', 'και', 'να', 'το', 'τα', 'την', 'τον', 'σου', 'ένα', 'η', 'ο', 'οι', 'με', 'σε']);

/** Lines of even length: the fewest that fit, then the least ragged, preferring to break where one would pause. */
function balance(text: string, max: number, weight: number, size: number): string[] | null {
  const words = text.split(/\s+/).filter(Boolean), n = words.length;
  const memo = new Map<number, { lines: number; cost: number; next: number }>();
  const solve = (i: number): { lines: number; cost: number; next: number } => {
    if (i === n) return { lines: 0, cost: 0, next: n };
    let best = memo.get(i);
    if (best) return best;
    best = { lines: 1e9, cost: 1e18, next: n };
    for (let j = i + 1; j <= n; j++) {
      const w = width(words.slice(i, j).join(' '), weight, size);
      if (w > max) break;
      const rest = solve(j);
      const lines = rest.lines + 1;
      let cost = (max - w) ** 2 * (j === n ? .35 : 1) + rest.cost;
      const tail = words[j - 1];
      if (j < n) {
        if (/[,.;:!·]$/.test(tail)) cost -= (max * .2) ** 2;
        else if (CLINGS.has(tail.toLowerCase())) cost += (max * .3) ** 2;
      } else if (j - i === 1 && i > 0) cost += (max * .6) ** 2;
      if (lines < best.lines || (lines === best.lines && cost < best.cost)) best = { lines, cost, next: j };
    }
    memo.set(i, best);
    return best;
  };
  if (solve(0).lines >= 1e9) return null;
  const out: string[] = [];
  for (let i = 0; i < n; i = solve(i).next) out.push(words.slice(i, solve(i).next).join(' '));
  return out;
}

/** The largest setting that fits the box. `min` is the body size below which we would rather crowd than shrink. */
export function setWish(wish: Wish, w: number, h: number, min: number, max: number, em = 19): Setting {
  const sentences = wish.message.match(/[^.!;]+[.!;]?/g)?.map((s) => s.trim()).filter(Boolean) ?? [wish.message];
  let made: Setting | null = null;
  for (let size = max; ; size -= .5) {
    const last = size <= min - 2.5;
    const measure = Math.min(w * .96, size * em);
    const bodyLines = sentences.map((s) => balance(s, measure, 540, size));
    let helloSize = Math.round(size * 1.65);
    while (helloSize > size && width(wish.hello, 760, helloSize) > w * .96) helloSize--;
    if (bodyLines.some((l) => !l) && !last) continue;
    const lead = size * 1.42, lines: Line[] = [];
    let y = size;
    if (wish.hello) { // otherwise it is engraved on the plinth
      y = helloSize * .92;
      lines.push({ text: wish.hello, x: w / 2, y, size: helloSize, weight: 760 });
      y += helloSize * .34 + lead * .86;
    }
    bodyLines.forEach((group, i) => {
      for (const text of group ?? [sentences[i]]) { lines.push({ text, x: w / 2, y, size, weight: 540 }); y += lead; }
      y += size * .22;
    });
    const signSize = Math.round(size * 1.45), d = Math.round(Math.max(44, size * 3.1));
    const signW = width(wish.sign, 700, signSize), gap = size * .7;
    const signY = y - lead * .42 + d * .5;
    const left = (w - signW - gap - d) / 2;
    lines.push({ text: wish.sign, x: left + signW / 2, y: signY + signSize * .34, size: signSize, weight: 700 });
    const seal = { x: left + signW + gap + d / 2, y: signY, d };
    made = { w, h, lines, seal, size, top: 0, bottom: signY + d / 2 };
    if (made.bottom <= h || last) break;
  }
  // centre what is left of the box
  const lift = Math.max(0, (h - made.bottom) / 2);
  for (const l of made.lines) l.y += lift;
  made.seal.y += lift; made.top = lift; made.bottom += lift;
  return made;
}

/** Letters with their accents; spaces take no turn. */
const glyphs = (text: string) => text.match(/\P{M}\p{M}*/gu) ?? [];
export const letters = (text: string) => glyphs(text).filter((c) => c.trim()).length;

/** Where the pen stands for each letter, in the order in which they are written. */
export function penPath(s: Setting): { x: number; y: number }[] {
  return s.lines.flatMap((l) => {
    const left = l.x - width(l.text, l.weight, l.size) / 2; let done = '';
    return glyphs(l.text).flatMap((c) => { const a = width(done, l.weight, l.size); done += c; const b = width(done, l.weight, l.size); return c.trim() ? [{ x: left + (a + b) / 2, y: l.y - l.size * .32 }] : []; });
  });
}

/** The ink mask. Red: the ink. Blue: whose turn it is, the first letter 1, the next 2, so the wish can be written one by one. */
export function paintMask(canvas: HTMLCanvasElement, s: Setting, scale: number) {
  const W = Math.max(2, Math.round(s.w * scale)), H = Math.max(2, Math.round(s.h * scale));
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const g = canvas.getContext('2d')!;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.setTransform(W / s.w, 0, 0, H / s.h, 0, 0);
  let turn = 0;
  s.lines.forEach((l, i) => {
    const prev = s.lines[i - 1], next = s.lines[i + 1];
    const top = prev ? (prev.y + l.y - l.size * .75) / 2 + prev.size * .12 : 0, bottom = next ? (l.y + next.y - next.size * .75) / 2 + l.size * .12 : s.h;
    const all = glyphs(l.text), left = l.x - width(l.text, l.weight, l.size) / 2;
    let done = '', x = 0;
    all.forEach((c, k) => {
      if (c.trim()) turn++;
      done += c;
      const to = k === all.length - 1 ? s.w : left + width(done, l.weight, l.size);
      g.fillStyle = `rgb(0,0,${Math.min(250, Math.max(1, turn))})`; g.fillRect(x, top, to - x, bottom - top); x = to;
    });
  });
  g.globalCompositeOperation = 'lighter'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#f00';
  for (const l of s.lines) { g.font = font(l.weight, l.size); g.fillText(l.text, l.x, l.y); }
  g.globalCompositeOperation = 'source-over';
  return canvas;
}

/** The same setting in light, for where the wish lies over trees and sky instead of snow: its first `count` letters. */
export function paintLit(g: CanvasRenderingContext2D, s: Setting, count: number) {
  g.textBaseline = 'alphabetic'; g.fillStyle = '#fdf7ee'; g.shadowColor = 'rgba(2,7,22,.95)';
  for (const l of s.lines) {
    if (count <= 0) break;
    const n = letters(l.text), left = l.x - width(l.text, l.weight, l.size) / 2;
    let text = l.text;
    if (count < n) { let k = 0; text = glyphs(l.text).filter((c) => (c.trim() ? k++ : k) < count).join(''); }
    count -= n;
    g.font = font(l.weight, l.size); g.textAlign = 'left';
    g.shadowBlur = 14; g.fillText(text, left, l.y); // a soft dusk round the letters, then their own crisp edge
    g.shadowBlur = 3; g.fillText(text, left, l.y);
  }
  g.shadowBlur = 0;
}
