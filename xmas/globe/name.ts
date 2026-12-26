// The name as carved 3D letters with snow on their shoulders: canvas raster -> distance field -> mesh.
import greek from './fonts/commissioner-greek-flar-normal.woff2?url';
import latin from './fonts/commissioner-latin-flar-normal.woff2?url';
import latinExt from './fonts/commissioner-latin-ext-flar-normal.woff2?url';

const FAMILY = 'XmasName', EM = 132, PAD = 22, SPREAD = 40;
export const NAME_SPREAD = SPREAD;

async function font() {
  const faces = [
    [greek, 'U+0370-03FF, U+1F00-1FFF'],
    [latin, 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F'],
    [latinExt, 'U+0100-02BA, U+1E00-1EFF, U+2C60-2C7F, U+A720-A7FF'],
  ].map(([url, unicodeRange]) => new FontFace(FAMILY, `url(${url})`, { weight: '100 900', unicodeRange }));
  for (const f of faces) (document.fonts as unknown as { add(f: FontFace): void }).add(f);
  await Promise.all(faces.map((f) => f.load().catch(() => f)));
}

/** Squared distance transform of one line (Felzenszwalb). */
function edt1(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array) {
  let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]);
    while (s <= z[k]) { k--; s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]); }
    v[++k] = q; z[k] = s; z[k + 1] = 1e20;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; }
}
function edt(mask: Uint8Array, W: number, H: number, want: number) {
  const n = Math.max(W, H), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  const out = new Float64Array(W * H);
  for (let i = 0; i < W * H; i++) out[i] = mask[i] === want ? 0 : 1e12;
  for (let x = 0; x < W; x++) { for (let y = 0; y < H; y++) f[y] = out[y * W + x]; edt1(f, H, d, v, z); for (let y = 0; y < H; y++) out[y * W + x] = d[y]; }
  for (let y = 0; y < H; y++) { for (let x = 0; x < W; x++) f[x] = out[y * W + x]; edt1(f, W, d, v, z); for (let x = 0; x < W; x++) out[y * W + x] = d[x]; }
  return out;
}
function sdf(mask: Uint8Array, W: number, H: number) {
  const inner = edt(mask, W, H, 0), outer = edt(mask, W, H, 1), s = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) s[i] = mask[i] ? Math.sqrt(inner[i]) - .5 : .5 - Math.sqrt(outer[i]);
  const t = s.slice();
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const o = y * W + x;
    s[o] = (t[o] * 4 + 2 * (t[o - 1] + t[o + 1] + t[o - W] + t[o + W]) + t[o - W - 1] + t[o - W + 1] + t[o + W - 1] + t[o + W + 1]) / 16;
  }
  return s;
}

/** Marching squares over a cell of the field: every edge segment with the field's outward normal. */
function segments(f: Float32Array, W: number, x0: number, y0: number, w: number, h: number, step: number, fn: (ax: number, ay: number, bx: number, by: number) => void) {
  const at = (x: number, y: number) => f[y * W + x];
  for (let y = y0; y + step < y0 + h; y += step) for (let x = x0; x + step < x0 + w; x += step) {
    const v = [at(x, y), at(x + step, y), at(x + step, y + step), at(x, y + step)];
    const c = [[x, y], [x + step, y], [x + step, y + step], [x, y + step]];
    const cut: number[][] = [];
    for (let e = 0; e < 4; e++) {
      const a = v[e], b = v[(e + 1) % 4];
      if ((a > 0) !== (b > 0)) { const t = a / (a - b), p = c[e], q = c[(e + 1) % 4]; cut.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
    for (let i = 0; i + 1 < cut.length; i += 2) fn(cut[i][0], cut[i][1], cut[i + 1][0], cut[i + 1][1]);
  }
}

export type Mound = { verts: number[]; shadow: number[] };

/** A soft ridge of snow from `base` up to `top`; vertex = position, normal, alpha. */
export function mound(out: number[], x0: number, x1: number, z: number, back: number, front: number, base: (x: number) => number, top: number, seed: number) {
  const NX = 64, NZ = 12;
  const n = (x: number) => Math.sin(x * 17 + seed) * .5 + Math.sin(x * 41 + seed * 3) * .3 + Math.sin(x * 89 + seed * 7) * .2;
  const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const P = (i: number, j: number) => {
    const x = x0 + (x1 - x0) * i / NX, t = j / NZ * 2 - 1;           // t: -1 back .. 1 front
    const zz = z + (t < 0 ? t * back : t * front) * (1 + .16 * n(x * 1.7));
    const end = smooth(0, .11, x - x0) * smooth(0, .11, x1 - x);
    const prof = Math.pow(Math.max(0, 1 - Math.abs(t) ** 2.2), .75);
    const b = base(x);
    return [x, b + (top + .012 * n(x) - b) * prof * end, zz];
  };
  const G: number[][] = [];
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) G.push(P(i, j));
  const at = (i: number, j: number) => G[Math.max(0, Math.min(NZ, j)) * (NX + 1) + Math.max(0, Math.min(NX, i))];
  const vert = (i: number, j: number) => {
    const p = at(i, j), a = at(i - 1, j), b = at(i + 1, j), c = at(i, j - 1), d = at(i, j + 1);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
    let nx = v[1] * u[2] - v[2] * u[1], ny = v[2] * u[0] - v[0] * u[2], nz = v[0] * u[1] - v[1] * u[0];
    const l = Math.hypot(nx, ny, nz) || 1;
    if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const alpha = smooth(0, 5, i) * smooth(0, 5, NX - i) * smooth(0, 2.2, NZ - j) * smooth(0, 1.5, j);
    out.push(p[0], p[1], p[2], nx / l, ny / l, nz / l, alpha);
  };
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    vert(i, j); vert(i + 1, j); vert(i, j + 1); vert(i, j + 1); vert(i + 1, j); vert(i + 1, j + 1);
  }
}

/** A dark soft strip lying on the snow: where things touch it. */
function contact(out: number[], x0: number, x1: number, z: number, hz: number, y: number, a: number) {
  const xs = [x0 - .05, x0 + .02, x1 - .02, x1 + .05], zs = [z - hz, z - hz * .25, z + hz * .25, z + hz];
  const al = [0, 1, 1, 0];
  const v = (i: number, j: number) => out.push(xs[i], y, zs[j], 0, 0, 0, a * al[i] * al[j]);
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { v(i, j); v(i + 1, j); v(i, j + 1); v(i, j + 1); v(i + 1, j); v(i + 1, j + 1); }
}

export type NameMesh = {
  atlas: ImageData; verts: Float32Array;      // pos3 norm3 uv2 letter part
  drift: Float32Array; shadow: Float32Array;  // pos3 norm3 alpha
  letters: number; height: number;
};

export async function buildName(name: string, ground: number): Promise<NameMesh> {
  await font();
  const clean = name.normalize('NFC').trim().replace(/\s+/g, ' ') || '2027';
  const cv = document.createElement('canvas');
  const cx = cv.getContext('2d', { willReadFrequently: true })!;
  const face = `800 ${EM}px ${FAMILY}, sans-serif`;
  cx.font = face;
  const wordW = (s: string) => cx.measureText(s).width / EM + Array.from(s).length * .035;
  // (no lookbehind: Safari before 16.4 cannot parse it) break at spaces and hyphens; a hyphen at the break is dropped
  const words = clean.match(/[^- ]*[- ]|[^- ]+/g) ?? [clean];
  // the stage is x -.74 .. .32: the figure to the right of it stays free
  const MAXW = 1.06, HMAX = .25;
  let rows = [clean];
  if (words.length > 1 && MAXW / wordW(clean) < .25) {
    let best = Infinity;
    for (let i = 1; i < words.length; i++) {
      const trim = (l: string[]) => l.join('').replace(/[- ]+$/, '');
      const a = trim(words.slice(0, i)), b = trim(words.slice(i));
      const w = Math.max(wordW(a), wordW(b));
      if (w < best) { best = w; rows = [a, b]; }
    }
  }
  const two = rows.length > 1;
  const size = Math.min(HMAX / .72 * (two ? .78 : 1), MAXW / Math.max(...rows.map(wordW)));
  // long names grow taller than they are wide, so that they stay readable on a phone
  const tall = Math.max(1, Math.min(1.42, (two ? .15 : .2) / (.72 * size)));
  const u = size / EM, depth = Math.min(.085, size * .24);
  const desc = /[gjpqyβγζημξρςφχψ]/u;

  // pack the glyphs
  type G = { ch: string; row: number; pen: number; adv: number; ax: number; ay: number; w: number; h: number };
  const glyphs: G[] = [], cellH = Math.round(EM * 1.3) + PAD * 2;
  let ax = 0, ay = 0;
  rows.forEach((row, r) => {
    let pen = 0;
    for (const ch of Array.from(row)) {
      const adv = cx.measureText(ch).width + EM * .035;
      if (ch !== ' ' && glyphs.length < 40) {
        const w = Math.ceil(adv) + PAD * 2;
        if (ax + w > 1024) { ax = 0; ay += cellH; }
        glyphs.push({ ch, row: r, pen, adv, ax, ay, w, h: cellH });
        ax += w;
      }
      pen += ch === ' ' ? adv * 1.15 : adv;
    }
  });
  const W = 1024, H = ay + cellH, baseIn = PAD + Math.round(EM * .98);
  cv.width = W; cv.height = H;
  cx.font = face; cx.fillStyle = cx.strokeStyle = '#fff'; cx.lineJoin = 'round'; cx.lineWidth = EM * .046; cx.textBaseline = 'alphabetic';
  for (const g of glyphs) { cx.strokeText(g.ch, g.ax + PAD + EM * .018, g.ay + baseIn); cx.fillText(g.ch, g.ax + PAD + EM * .018, g.ay + baseIn); }
  const img = cx.getImageData(0, 0, W, H).data;
  const mask = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) mask[i] = img[i * 4 + 3] > 127 ? 1 : 0;

  // snow lies on every edge that faces the sky: a little above it, a little draped over it
  const cap = new Float32Array(W * H);
  for (const g of glyphs) for (let x = g.ax; x < g.ax + g.w; x++) {
    const wob = .75 + .3 * Math.sin(x * .11 + g.ax) + .2 * Math.sin(x * .29 + g.ay * 3);
    for (let y = g.ay + 1; y < g.ay + g.h; y++) {
      if (!mask[y * W + x] || mask[(y - 1) * W + x]) continue;
      let run = 0; while (y + run < g.ay + g.h && mask[(y + run) * W + x]) run++;
      if (run < 5) continue;
      const k2 = two ? .8 : 1, up = EM * .06 * wob * k2 / tall, down = Math.min(run * .45, EM * .048 * wob * k2 / tall);
      for (let k = Math.round(-up); k <= down; k++) if (y + k > g.ay && y + k < g.ay + g.h) cap[(y + k) * W + x] = 1;
    }
  }
  const capMask = new Uint8Array(W * H), R = Math.round(EM * .032), tmp = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = R; x < W - R; x++) { let s = 0; for (let k = -R; k <= R; k++) s += cap[y * W + x + k]; tmp[y * W + x] = s / (2 * R + 1); }
  for (let y = R; y < H - R; y++) for (let x = 0; x < W; x++) { let s = 0; for (let k = -R; k <= R; k += 1) s += tmp[(y + k) * W + x]; capMask[y * W + x] = s / (2 * R + 1) > .42 ? 1 : 0; }

  const soften = (s: Float32Array) => {                 // round every corner a little
    for (let n = 0; n < 4; n++) {
      const t = s.slice();
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const o = y * W + x; s[o] = (t[o - 1] + t[o + 1] + t[o - W] + t[o + W] + 2 * t[o]) / 6; }
    }
    return s;
  };
  const body = soften(sdf(mask, W, H)), snow = soften(sdf(capMask, W, H));
  const atlas = new ImageData(W, H);
  const enc = (v: number) => Math.max(0, Math.min(255, (v / SPREAD + .5) * 255));
  for (let i = 0; i < W * H; i++) { atlas.data[i * 4] = enc(body[i]); atlas.data[i * 4 + 1] = enc(snow[i]); atlas.data[i * 4 + 3] = 255; }

  // meshes
  const rowW = rows.map((_, r) => { const list = glyphs.filter((g) => g.row === r); const l = list[list.length - 1]; return l ? l.pen + l.adv : 0; });
  const rowZ = two ? [.25, .48] : [.40];
  const low = rows.map((r) => (desc.test(r) ? .17 * size : .012));
  const frontBase = ground + low[rows.length - 1];
  const rowY = two ? [frontBase + size * tall * (desc.test(rows[0]) ? 1.18 : 1.04), frontBase] : [frontBase];
  const verts: number[] = [], caps: number[] = [], out = two ? .22 : .34;
  const CX = -.21;
  glyphs.forEach((g, i) => {
    const seed = Math.sin(i * 12.9898 + g.ch.codePointAt(0)!) * 43758.5453, j = seed - Math.floor(seed);
    const x0 = CX - rowW[g.row] * u / 2 + g.pen * u, y0 = rowY[g.row], z0 = rowZ[g.row] + (j - .5) * .018;
    const mid = x0 + g.adv * u / 2, tilt = (((j * 7.13) % 1) - .5) * .06, c = Math.cos(tilt), s = Math.sin(tilt);
    const world = (px: number, py: number, z: number) => {
      const x = x0 + (px - g.ax - PAD) * u - mid, y = (g.ay + baseIn - py) * u * tall;
      return [mid + x * c - y * s, y0 + x * s + y * c, z];
    };
    for (const part of [0, 1, 2, 3]) {
      const isCap = part > 1, front = part % 2 === 0, list = isCap ? caps : verts;
      const zf = z0 + (isCap ? .007 : 0), zb = z0 - depth - (isCap ? .007 : 0);
      if (front) {
        const q = [[g.ax, g.ay], [g.ax + g.w, g.ay], [g.ax, g.ay + g.h], [g.ax, g.ay + g.h], [g.ax + g.w, g.ay], [g.ax + g.w, g.ay + g.h]];
        for (const [px, py] of q) list.push(...world(px, py, zf), 0, 0, 1, px / W, py / H, i, part, (g.ay + baseIn - py) / (EM * .72));
      } else {
        const field = isCap ? snow : body;
        const at = (x: number, y: number) => field[Math.max(0, Math.min(H - 1, Math.round(y))) * W + Math.max(0, Math.min(W - 1, Math.round(x)))];
        const nrm = (x: number, y: number) => {
          let nx = at(x - 4, y) - at(x + 4, y), ny = at(x, y + 4) - at(x, y - 4);
          const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
          return [nx * c - ny * s, nx * s + ny * c, isCap ? .22 : .04];
        };
        segments(field, W, g.ax, g.ay, g.w, g.h, 2, (ax0, ay0, bx0, by0) => {
          const na = nrm(ax0, ay0), nb = nrm(bx0, by0);
          const A = world(ax0, ay0, zf), B = world(bx0, by0, zf), C = world(ax0, ay0, zb), D = world(bx0, by0, zb);
          const ha = (g.ay + baseIn - ay0) / (EM * .72), hb = (g.ay + baseIn - by0) / (EM * .72);
          const v = (p: number[], n: number[], h = ha) => list.push(p[0], p[1], p[2], n[0], n[1], n[2], 0, 0, i, part, h);
          for (const p of [C, D]) { p[0] += depth * out; p[1] += depth * out; }
          v(A, na); v(B, nb, hb); v(C, na); v(C, na); v(B, nb, hb); v(D, nb, hb);
        });
      }
    }
  });
  const drift: number[] = [], shadow: number[] = [];
  rows.forEach((_, r) => {
    const x0 = CX - rowW[r] * u / 2, x1 = CX + rowW[r] * u / 2, z = rowZ[r] - depth / 2, back = r === 0 && two, from = drift.length;
    mound(drift, x0 - .1, x1 + .1, z, back ? .07 : .09, back ? .09 : .10, () => ground - .025, rowY[r] + (back ? .012 : .016), r * 5 + 1);
    // the bank under a back row lies in blue shade, so the row before it stands out
    if (back) for (let i = from; i < drift.length; i += 7) { drift[i + 3] *= 2; drift[i + 4] *= 2; drift[i + 5] *= 2; }
    contact(shadow, x0, x1, rowZ[r] + .006, .042, rowY[r] + .019, .6);
  });
  return { atlas, verts: new Float32Array(verts.concat(caps)), drift: new Float32Array(drift), shadow: new Float32Array(shadow), letters: glyphs.length, height: size * .72 * tall };
}
