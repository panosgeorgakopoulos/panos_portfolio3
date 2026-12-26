// Turn the automaton's hex wedge into a faceted cartesian texture of the same 30 degree wedge.
// R: ice coverage (edge at .5)  G: relief  B: moment of freezing 0..1
import { Crystal } from './gg';
import { RADIUS } from './weather';

export const TW = 768, TH = 448, EXTENT = RADIUS + 8;
const PAD = 24, TPC = TW / EXTENT; // texels per cell
const UNFROZEN = 2;

/**
 * Frost makes ragged edges a few cells wide. Grey-scale morphology on the hex lattice, applied to the
 * freezing moments, removes them at every moment of growth at once: what is left has straight sides
 * along the crystal's own axes, both while it grows and when it is done.
 */
function facet(cr: Crystal, time: Float32Array) {
  const { nb, n } = cr;
  let src: Float32Array = time, dst: Float32Array = new Float32Array(n);
  const pass = (grow: boolean) => {
    for (let x = 0, p = 0; x < n; x++, p += 6) {
      let v = src[x];
      for (let t = 0; t < 6; t++) { const w = src[nb[p + t]]; if (grow ? w < v : w > v) v = w; }
      dst[x] = v;
    }
    const s = src; src = dst; dst = s;
  };
  pass(true); pass(true); pass(false); pass(false); // close: fill pits and hairline slits
  pass(false); pass(true);                          // open: shave burrs and needles
  return src;
}

type Loop = number[]; // x0, y0, x1, y1, ...

/** Iso-lines of a sampled field at .5, as closed loops (marching squares). */
function trace(f: Float32Array, W: number, H: number): Loop[] {
  const next = new Int32Array(2 * W * H).fill(-1), starts: number[] = [];
  // edge ids: horizontal edge right of a sample = 2o, vertical edge below it = 2o+1
  const link = (from: number, to: number) => { next[from] = to; starts.push(from); };
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
    const o = y * W + x;
    const code = +(f[o] > .5) | (+(f[o + 1] > .5) << 1) | (+(f[o + W + 1] > .5) << 2) | (+(f[o + W] > .5) << 3);
    if (code === 0 || code === 15) continue;
    const top = 2 * o, bottom = 2 * (o + W), left = 2 * o + 1, right = 2 * (o + 1) + 1;
    switch (code) {
      case 1: link(left, top); break; case 2: link(top, right); break; case 3: link(left, right); break;
      case 4: link(right, bottom); break; case 5: link(left, top); link(right, bottom); break;
      case 6: link(top, bottom); break; case 7: link(left, bottom); break; case 8: link(bottom, left); break;
      case 9: link(bottom, top); break; case 10: link(top, right); link(bottom, left); break;
      case 11: link(bottom, right); break; case 12: link(right, left); break; case 13: link(right, top); break;
      case 14: link(top, left); break;
    }
  }
  const loops: Loop[] = [];
  for (const start of starts) {
    if (next[start] < 0) continue;
    const loop: Loop = [];
    for (let e = start; next[e] >= 0;) {
      const o = e >> 1, x = o % W, y = (o - x) / W, down = e & 1;
      const t = (.5 - f[o]) / (f[o + (down ? W : 1)] - f[o]);
      loop.push(down ? x : x + t, down ? y + t : y);
      const to = next[e]; next[e] = -1; e = to;
    }
    loops.push(loop);
  }
  return loops;
}

/** Douglas-Peucker: a ragged outline becomes the straight facets it wavers around. */
function facets(loop: Loop, eps: number, minArea: number): Loop | null {
  const n = loop.length / 2;
  let area = 0;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += loop[2 * i] * loop[2 * j + 1] - loop[2 * j] * loop[2 * i + 1]; }
  if (Math.abs(area) / 2 < minArea) return null;
  const far = (from: number) => {
    let best = 0, at = from;
    for (let i = 0; i < n; i++) { const d = Math.hypot(loop[2 * i] - loop[2 * from], loop[2 * i + 1] - loop[2 * from + 1]); if (d > best) { best = d; at = i; } }
    return at;
  };
  const a = far(0), b = far(a), keep = new Uint8Array(n);
  keep[a] = keep[b] = 1;
  const stack = [a, b, b, a];
  while (stack.length) {
    const to = stack.pop()!, from = stack.pop()!;
    const ax = loop[2 * from], ay = loop[2 * from + 1], dx = loop[2 * to] - ax, dy = loop[2 * to + 1] - ay, len = Math.hypot(dx, dy) || 1;
    let best = eps, at = -1;
    for (let i = (from + 1) % n; i !== to; i = (i + 1) % n) {
      const d = Math.abs((loop[2 * i] - ax) * dy - (loop[2 * i + 1] - ay) * dx) / len;
      if (d > best) { best = d; at = i; }
    }
    if (at >= 0) { keep[at] = 1; stack.push(from, at, at, to); }
  }
  const out: Loop = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(loop[2 * i], loop[2 * i + 1]);
  return out.length >= 6 ? out : null;
}

/** Signed distance to the polygons (positive inside), exact within `band` of an edge: true flat planes. */
function distance(loops: Loop[], W: number, H: number, band: number) {
  const d = new Float32Array(W * H).fill(band * band), cuts: number[][] = Array.from({ length: H }, () => []);
  for (const loop of loops) for (let i = 0; i < loop.length; i += 2) {
    const ax = loop[i], ay = loop[i + 1], bx = loop[(i + 2) % loop.length], by = loop[(i + 3) % loop.length];
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - band)), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx) + band));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by) - band)), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by) + band));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      let t = ((x - ax) * dx + (y - ay) * dy) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = x - ax - t * dx, ey = y - ay - t * dy, v = ex * ex + ey * ey, o = y * W + x;
      if (v < d[o]) d[o] = v;
    }
    for (let y = Math.max(0, Math.ceil(Math.min(ay, by))); y < Math.max(ay, by) && y < H; y++) cuts[y].push(ax + (y - ay) * dx / dy);
  }
  for (let y = 0; y < H; y++) {
    const c = cuts[y].sort((a, b) => a - b);
    let k = 0, inside = false;
    for (let x = 0; x < W; x++) {
      while (k < c.length && c[k] <= x) { inside = !inside; k++; }
      const o = y * W + x;
      d[o] = inside ? Math.sqrt(d[o]) : -Math.sqrt(d[o]);
    }
  }
  return d;
}

/** Average over frozen neighbours, a few times. */
function level(cr: Crystal, src: Float32Array, age: Float32Array, times: number) {
  const { nb, n } = cr;
  let dst = new Float32Array(src);
  for (let it = 0; it < times; it++) {
    for (let x = 0, p = 0; x < n; x++, p += 6) {
      if (age[x] >= UNFROZEN) continue;
      let s = src[x], k = 1;
      for (let t = 0; t < 6; t++) { const y = nb[p + t]; if (age[y] < UNFROZEN) { s += src[y]; k++; } }
      dst[x] = s / k;
    }
    const s = src; src = dst; dst = s;
  }
  return src;
}

function box(src: Float32Array, tmp: Float32Array, W: number, H: number, r: number) {
  const k = 1 / (2 * r + 1);
  for (let y = 0; y < H; y++) {
    const o = y * W;
    let s = src[o] * (r + 1);
    for (let x = 1; x <= r; x++) s += src[o + x];
    for (let x = 0; x < W; x++) { tmp[o + x] = s * k; s += src[o + Math.min(W - 1, x + r + 1)] - src[o + Math.max(0, x - r)]; }
  }
  for (let x = 0; x < W; x++) {
    let s = tmp[x] * (r + 1);
    for (let y = 1; y <= r; y++) s += tmp[x + y * W];
    for (let y = 0; y < H; y++) { src[x + y * W] = s * k; s += tmp[x + Math.min(H - 1, y + r + 1) * W] - tmp[x + Math.max(0, y - r) * W]; }
  }
}

/** `when(born)` maps a freezing step to 0..1 growth progress. */
export function raster(cr: Crystal, when: (born: number) => number): Float32Array {
  const frozen = new Float32Array(cr.n);
  for (let x = 0; x < cr.n; x++) frozen[x] = cr.a[x] ? when(cr.born[x]) : UNFROZEN;
  const shape = facet(cr, frozen);
  // a calm freezing front, so the growing edge is as clean as the finished one
  const age = level(cr, shape.slice(), shape, 3);

  // thickness: the automaton's ice mass, levelled over a few cells so ridges are broad and clean
  const ice = new Float32Array(cr.n);
  for (let x = 0; x < cr.n; x++) ice[x] = cr.a[x] ? Math.min(1, Math.max(0, (cr.c[x] - .7) / 1.5)) : 0;
  const thick = level(cr, ice, shape, 6);

  // only the part of the wedge the crystal has reached is worked on
  const reach = Math.min(EXTENT, cr.radius + 6) * TPC;
  const w = Math.min(TW, Math.ceil(reach)), h = Math.min(TH, Math.ceil(reach * .52) + 8);
  const W = w + PAD * 2, H = h + PAD * 2, N = W * H;
  const mask = new Float32Array(N), mass = new Float32Array(N), time = new Float32Array(N).fill(UNFROZEN), tmp = new Float32Array(N);
  const scale = 1 / TPC, sy = 2 / Math.sqrt(3), R = cr.R;
  const cells = new Int32Array(3), weight = new Float64Array(3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const px = (x - PAD + .5) * scale, py = (y - PAD + .5) * scale;
    const j = py * sy, i = px - j / 2;
    const i0 = Math.floor(i), j0 = Math.floor(j), fi = i - i0, fj = j - j0;
    const upper = fi + fj > 1;
    weight[0] = upper ? 1 - fj : fi; weight[1] = upper ? 1 - fi : fj; weight[2] = upper ? fi + fj - 1 : 1 - fi - fj;
    let m = 0, c = 0, t = 0;
    for (let v = 0; v < 3; v++) {
      const a = v === 0 ? i0 + 1 : v === 1 ? i0 : upper ? i0 + 1 : i0, b = v === 0 ? j0 : v === 1 ? j0 + 1 : upper ? j0 + 1 : j0;
      const p = a < 0 ? -a : a, q = b < 0 ? -b : b, s = a + b < 0 ? -a - b : a + b;
      const hi = Math.max(p, q, s), lo = Math.min(p, q, s);
      cells[v] = hi > R ? -1 : Crystal.index(p + q + s - hi - lo, lo);
      if (cells[v] < 0 || age[cells[v]] >= UNFROZEN) continue;
      const wv = weight[v];
      m += wv; c += wv * thick[cells[v]]; t += wv * age[cells[v]];
    }
    const o = y * W + x;
    mask[o] = m;
    if (m > 0) { mass[o] = c / m; time[o] = t / m; }
  }
  // carry each freezing moment to the texels just outside it (nearest wins), so the growing edge antialiases
  const away = new Float32Array(N);
  for (let o = 0; o < N; o++) away[o] = mask[o] > 0 ? 0 : 1e4;
  const steps = [1, W, W + 1], lengths = [1, 1, 1.414];
  for (let pass = 0; pass < 2; pass++) for (let n = W + 1; n < N - W - 1; n++) {
    const o = pass ? N - 1 - n : n;
    for (let v = 0; v < 3; v++) {
      const q = pass ? o + steps[v] : o - steps[v];
      if (away[q] + lengths[v] < away[o]) { away[o] = away[q] + lengths[v]; time[o] = time[q]; }
    }
  }

  // the outline, and inside it the outline of the thicker ice, each cut into straight facets
  for (let x = 0; x < W; x++) mask[x] = mask[N - 1 - x] = mass[x] = mass[N - 1 - x] = 0;
  for (let y = 0; y < H; y++) mask[y * W] = mask[y * W + W - 1] = mass[y * W] = mass[y * W + W - 1] = 0;
  const cut = (field: Float32Array, eps: number, minArea: number) =>
    trace(field, W, H).map((l) => facets(l, eps * TPC, minArea * TPC * TPC)).filter((l): l is Loop => !!l);
  const bevel = 3.4 * TPC, step = 2.2 * TPC;
  const edge = distance(cut(mask, 1.55, 8), W, H, bevel);
  for (let o = 0; o < N; o++) mass[o] = mass[o] > .34 ? .5 + Math.min(.5, mass[o] - .34) : Math.max(0, .5 - (.34 - mass[o]) * 2);
  const core = distance(cut(mass, 2.3, 70), W, H, step);

  const cover = new Float32Array(N), relief = new Float32Array(N);
  for (let o = 0; o < N; o++) {
    const d = edge[o];
    cover[o] = Math.min(1, Math.max(0, .5 + d / 5));
    if (d <= 0) continue;
    // the spine every arm of a snow crystal carries: two planes meeting along its axis
    const along = (o % W - PAD) / (cr.radius * TPC);
    const spine = Math.max(0, 1 - Math.abs((o - o % W) / W - PAD + .5) / (2.2 * TPC)) * Math.max(0, Math.min(1, along * 6, (1.04 - along) * 2.5));
    relief[o] = d / bevel * .64 + Math.max(0, Math.min(d, core[o])) / step * .2 + spine * Math.min(1, d / bevel) * .16;
  }
  box(relief, tmp, W, H, 1);

  const out = new Float32Array(TW * TH * 4);
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
    const p = (y * TW + x) * 4;
    out[p + 2] = 1.2; out[p + 3] = 1;
    if (x >= w || y >= h) continue;
    const o = (y + PAD) * W + x + PAD;
    out[p] = cover[o]; out[p + 1] = relief[o]; out[p + 2] = Math.min(1.2, time[o]);
  }
  return out;
}
