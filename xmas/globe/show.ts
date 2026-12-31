// The fireworks. Every spark's place follows from the time alone, so any moment can be held still for a picture.
// They burst far behind the globe, so they are placed in view angles (tangents), not in the village's space.
import * as S from './fire';

type V = [number, number, number];
type P2 = [number, number];
type Prog = { p: WebGLProgram; u: (n: string) => WebGLUniformLocation | null };
type Kind = 'peony' | 'mum' | 'willow' | 'palm' | 'ring' | 'crackle' | 'crystal' | 'year';
/** at: the moment it bursts. x -1..1 across the screen, y 0..1 from the treetops to the upper edge. from: a present, or the forest */
export type Shell = { at: number; kind: Kind; x: number; y: number; s: number; a: V; b: V; from?: number; rise?: number; seed?: number; tan?: P2; quiet?: boolean; far?: boolean; power?: number; front?: boolean }; // quiet, far: seen, hardly heard, and no light on the snow; front: before the trees, not behind them
export type Sky = { W: number; H: number; k: number; proj: number[]; globe: { cx: number; cy: number; r: number }; centre: { x: number; y: number; r: number }; width: number; height: number };
export type Bang = (event: 'rocket' | 'boom' | 'crackle', strength: number) => void;

const GOLD: V = [1, .50, .13], WARM: V = [1, .76, .44], RUBY: V = [1, .055, .05], GREEN: V = [.05, .86, .27], ICE: V = [.20, .52, 1], AMBER: V = [1, .28, .04];
// drag, fall, seconds, seconds of tail, pieces of tail, width, brightness, how far it lights the snow
const KINDS: Record<Kind, { k: number; g: number; life: number; tail: number; seg: number; w: number; hot: number; lit: number }> = {
  peony: { k: 2.5, g: .34, life: 2.1, tail: .20, seg: 4, w: 1.5, hot: 3.0, lit: 1 },
  mum: { k: 2.1, g: .30, life: 2.3, tail: .42, seg: 6, w: 1.3, hot: 2.5, lit: 1 },
  willow: { k: 1.55, g: .52, life: 3.7, tail: .85, seg: 10, w: 1.15, hot: 1.9, lit: .9 },
  palm: { k: 1.9, g: .50, life: 2.6, tail: .62, seg: 9, w: 2.7, hot: 2.4, lit: .9 },
  ring: { k: 2.6, g: .28, life: 1.9, tail: .22, seg: 4, w: 1.7, hot: 3.0, lit: .7 },
  crackle: { k: 2.3, g: .30, life: 2.5, tail: .10, seg: 3, w: 1.25, hot: 2.8, lit: .9 },
  crystal: { k: 3.0, g: .035, life: 3.9, tail: .10, seg: 3, w: 1.6, hot: 2.7, lit: 1.1 },
  year: { k: 4.2, g: .022, life: 4.4, tail: .07, seg: 4, w: 1.25, hot: 2.3, lit: 1.3 },
};

/** Seconds after midnight. Never more than three large flashes in one second. */
export const WRITE = 11.2, YEAR = 8.7, CRYSTAL = 4.75;
export const PROGRAMME: Shell[] = [
  { at: 1.00, kind: 'peony', x: -.62, y: .62, s: .74, a: RUBY, b: GOLD, from: 0 },
  { at: 1.36, kind: 'mum', x: .62, y: .74, s: .80, a: GOLD, b: AMBER, from: 1 },
  { at: 1.80, kind: 'willow', x: -.12, y: .92, s: .86, a: WARM, b: GOLD },
  { at: 2.20, kind: 'ring', x: .88, y: .40, s: .52, a: ICE, b: ICE, from: 3 },
  { at: 2.56, kind: 'crackle', x: -.86, y: .88, s: .66, a: WARM, b: GOLD, from: 4 },
  { at: 2.98, kind: 'peony', x: .30, y: .58, s: .70, a: GREEN, b: WARM },
  { at: 3.38, kind: 'palm', x: -.42, y: .60, s: .80, a: GOLD, b: AMBER, from: 2 },
  { at: 3.80, kind: 'willow', x: .78, y: .90, s: .78, a: WARM, b: GOLD, from: 5 },
  { at: CRYSTAL, kind: 'crystal', x: 0, y: .54, s: 1.12, a: ICE, b: [.52, .78, 1], rise: 1.25 },
  { at: 6.10, kind: 'peony', x: -.90, y: .34, s: .42, a: RUBY, b: AMBER, quiet: true },
  { at: 6.50, kind: 'peony', x: .92, y: .30, s: .42, a: GOLD, b: AMBER, quiet: true },
  { at: 7.30, kind: 'mum', x: -.66, y: .70, s: .72, a: GREEN, b: GOLD, from: 0 },
  { at: 7.66, kind: 'mum', x: .66, y: .70, s: .72, a: RUBY, b: GOLD, from: 1 },
  { at: 8.10, kind: 'crackle', x: 0, y: .50, s: .74, a: WARM, b: GOLD, from: 3 },
  { at: YEAR, kind: 'year', x: 0, y: .60, s: 1, a: WARM, b: GOLD, rise: .95 },
  { at: 9.75, kind: 'willow', x: -.88, y: .98, s: .62, a: WARM, b: GOLD, from: 4 },
  { at: 10.15, kind: 'willow', x: .88, y: .98, s: .62, a: WARM, b: GOLD, from: 5 },
  { at: 10.95, kind: 'peony', x: -.80, y: .30, s: .46, a: RUBY, b: GOLD, quiet: true },
  { at: 11.40, kind: 'peony', x: .82, y: .32, s: .46, a: GREEN, b: GOLD, quiet: true },
  // while the wish is written: a few more, softly, to either side
  { at: 12.9, kind: 'willow', x: .70, y: .62, s: .50, a: WARM, b: GOLD, quiet: true },
  { at: 14.5, kind: 'peony', x: -.74, y: .58, s: .48, a: GOLD, b: AMBER, quiet: true },
  { at: 16.0, kind: 'mum', x: .60, y: .70, s: .46, a: RUBY, b: GOLD, quiet: true },
  { at: 17.4, kind: 'willow', x: -.62, y: .72, s: .54, a: WARM, b: GOLD, quiet: true },
  // far off, over the villages behind the forest: small, low, all through the show
  ...Array.from({ length: 44 }, (_, i): Shell => {
    const r = (n: number) => { const v = Math.sin((i + 1) * n) * 43758.5453; return v - Math.floor(v); }, c = ([[GOLD, AMBER], [RUBY, GOLD], [WARM, GOLD], [GREEN, WARM], [ICE, ICE]] as [V, V][])[Math.floor(r(7.7) * 5)];
    return { at: 1.15 + i * .43 + r(3.1) * .2, kind: r(5.3) > .72 ? 'willow' : 'peony', x: ((i * .618) % 1) * 2 - 1, y: .06 + .34 * r(9.1), s: .20 + .15 * r(2.3), a: c[0], b: c[1], seed: 20 + i, far: true, rise: .7 };
  }),
];
/** The picture to keep: the year in full bloom, held still. */
export const PORTRAIT: { shell: Shell; age: number }[] = [
  { shell: { at: 0, kind: 'willow', x: -.80, y: .74, s: .84, a: WARM, b: GOLD }, age: 1.5 },
  { shell: { at: 0, kind: 'willow', x: .84, y: .80, s: .80, a: WARM, b: GOLD, seed: 4 }, age: 1.35 },
  { shell: { at: 0, kind: 'peony', x: .60, y: .30, s: .50, a: RUBY, b: GOLD }, age: .62 },
  { shell: { at: 0, kind: 'peony', x: -.58, y: .26, s: .46, a: ICE, b: ICE, seed: 7 }, age: .66 },
  { shell: { at: 0, kind: 'year', x: 0, y: .64, s: 1, a: WARM, b: GOLD }, age: 1.55 },
];
const LAST = 23;

const rnd = (seed: number) => { let s = (seed * 7919 + 13) % 2147483647; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };

/** `n` of the candidates, as evenly spread as they can be */
function spread(all: P2[], n: number, seed: number): P2[] {
  if (all.length <= n) return all;
  const r = rnd(seed), far = new Float32Array(all.length).fill(1e9), out: P2[] = [];
  let next = Math.floor(r() * all.length);
  while (out.length < n) {
    const p = all[next]; out.push(p);
    let best = -1;
    for (let i = 0; i < all.length; i++) { const d = (all[i][0] - p[0]) ** 2 + (all[i][1] - p[1]) ** 2; if (d < far[i]) far[i] = d; if (far[i] > best) { best = far[i]; next = i; } }
  }
  return out;
}
/** points inside a word, width -1..1, with the middle of the letter each belongs to */
export function wordPoints(text: string, n: number, weight = 800): { p: P2; mid: number }[] {
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!, em = 150;
  g.font = `${weight} ${em}px "Commissioner Snow", sans-serif`;
  const gap = em * .05, wide = Array.from(text).map((ch) => g.measureText(ch).width + gap), W = wide.reduce((a, b) => a + b, 0) - gap;
  c.width = Math.ceil(W + 8); c.height = Math.ceil(em);
  g.font = `${weight} ${em}px "Commissioner Snow", sans-serif`; g.fillStyle = '#fff'; g.textBaseline = 'alphabetic';
  let x = 4; const ends: number[] = [];
  Array.from(text).forEach((ch, i) => { g.fillText(ch, x, em * .86); x += wide[i]; ends.push(x); });
  const d = g.getImageData(0, 0, c.width, c.height).data, all: P2[] = [];
  for (let j = 1; j < c.height; j += 3) for (let i = 1; i < c.width; i += 3) if (d[(j * c.width + i) * 4 + 3] > 150) all.push([i, j]);
  const half = W / 2, midY = em * .86 - em * .345;
  return spread(all, n, 5).map(([i, j]) => {
    const l = ends.findIndex((e) => i < e), a = l > 0 ? ends[l - 1] : 4;
    return { p: [(i - 4 - half) / half, (midY - j) / half] as P2, mid: ((a + wide[Math.max(0, l)] / 2 - gap / 2) - 4 - half) / half };
  });
}
/** one twelfth of the name's own snowflake, unfolded into the whole */
function crystalPoints(star: Uint8Array | null, size: number): P2[] {
  const all: P2[] = [], T = Math.PI / 6;
  if (star) for (let j = 0; j < size / 2; j += 3) for (let i = size / 2; i < size; i += 3) {
    const x = (i / size) * 2 - 1, y = 1 - (j / size) * 2, a = Math.atan2(x, y);
    if (a <= T + .01 && star[(j * size + i) * 4] > 120 && Math.hypot(x, y) > .05) all.push([a, Math.hypot(x, y)]);
  }
  if (all.length < 24) for (let i = 1; i <= 24; i++) all.push([i % 3 ? .02 : .3 * (i / 24), i / 24]);
  const near = spread(all.map(([a, r]) => [Math.sin(a) * r, Math.cos(a) * r] as P2), 40, 3), out: P2[] = [];
  for (const [x, y] of near) for (let q = 0; q < 6; q++) for (const m of [1, -1]) { const c = Math.cos(q * T * 2), s = Math.sin(q * T * 2); out.push([x * m * c - y * s, x * m * s + y * c]); }
  return out;
}

export const PROGRAMS: [string, string][] = [[S.BURST_VS, S.BURST_FS], [S.HEAD_VS, S.HEAD_FS], [S.ROCKET_VS, S.HEAD_FS], [S.SMOKE_VS, S.SMOKE_FS], [S.EMBER_VS, S.EMBER_FS], [S.COUNT_VS, S.COUNT_FS]];
export type Show = ReturnType<typeof createShow>;
export function createShow(gl: WebGL2RenderingContext, prog: (vs: string, fs: string) => Prog, star: Uint8Array | null, starSize: number, sky: WebGLTexture) {
  const P = { burst: prog(S.BURST_VS, S.BURST_FS), head: prog(S.HEAD_VS, S.HEAD_FS), rocket: prog(S.ROCKET_VS, S.HEAD_FS), smoke: prog(S.SMOKE_VS, S.SMOKE_FS), ember: prog(S.EMBER_VS, S.EMBER_FS) };
  // each spark: where it goes (x y z), a number of its own, and the middle it starts from
  const group = (rows: number[][]) => {
    const vao = gl.createVertexArray()!, buf = gl.createBuffer()!, pts = gl.createVertexArray()!;
    for (const [v, div] of [[vao, 1], [pts, 0]] as const) {
      gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, buf); if (div) gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(rows.flat()), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0); gl.vertexAttribDivisor(0, div);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 16); gl.vertexAttribDivisor(1, div);
    }
    gl.bindVertexArray(null);
    return { vao, pts, n: rows.length };
  };
  const ball = (n: number, seed: number, rough: number) => {
    const r = rnd(seed), rows: number[][] = [];
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * (i + .5)) / n, a = i * 2.39996 + r() * .35, q = Math.sqrt(1 - y * y), v = 1 - rough * r();
      rows.push([Math.cos(a) * q * v, y * v, Math.sin(a) * q * v, r(), 0]);
    }
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [rows[i], rows[j]] = [rows[j], rows[i]]; } // so that fewer can be drawn
    return group(rows);
  };
  const ring = () => {
    const r = rnd(9), rows: number[][] = [];
    for (let i = 0; i < 64; i++) { const a = (i / 64) * 6.2832; const x = Math.cos(a), z = Math.sin(a); rows.push([x * .96, z * .34 + x * .22, z, r(), 0]); }
    for (let i = 0; i < 46; i++) { const y = 1 - (2 * (i + .5)) / 46, a = i * 2.39996, q = Math.sqrt(1 - y * y); rows.push([Math.cos(a) * q * .42, y * .42, Math.sin(a) * q * .42, r(), 0]); }
    return group(rows);
  };
  const flat = (points: { p: P2; mid: number }[]) => { const r = rnd(21); return group(points.map(({ p, mid }) => [p[0], p[1], 0, r(), mid])); };
  const palm = ball(26, 6, .12), sets: Record<Kind, ReturnType<typeof group>> = {
    peony: ball(170, 1, .16), mum: ball(150, 2, .10), willow: ball(120, 3, .22), palm, ring: ring(), crackle: ball(190, 5, .45),
    crystal: flat(crystalPoints(star, starSize).map((p) => ({ p, mid: 0 }))), year: flat([...wordPoints('2027', 560, 700), ...wordPoints('2027', 9999, 700).filter((_, i) => (i * 7919) % 5 === 0)]),
  };
  const empty = gl.createVertexArray()!;

  // sparks thrown by a sparkler, in css px on the finished picture
  const MAX = 420, embers = new Float32Array(MAX * 6), eVao = gl.createVertexArray()!, eBuf = gl.createBuffer()!;
  let count = 0;
  gl.bindVertexArray(eVao); gl.bindBuffer(gl.ARRAY_BUFFER, eBuf); gl.bufferData(gl.ARRAY_BUFFER, embers.byteLength, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0); gl.vertexAttribDivisor(0, 1);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 16); gl.vertexAttribDivisor(1, 1);
  gl.bindVertexArray(null);
  const dice = rnd(77);

  // ---------------------------------------------------------------- where things are
  const area = (o: Sky) => {
    const { cx, cy, r } = o.globe, q = o.centre.r / r;
    const left = o.centre.x - cx * q, right = o.centre.x + (o.width - cx) * q, top = o.centre.y + cy * q, low = .092;
    const tall = Math.max(.05, top - low);
    return { left, right, top, low, tall, unit: Math.min((right - left) * .5 * .80, Math.max(tall * .92, .070)) };
  };
  type Area = ReturnType<typeof area>;
  const middle = (s: Shell, a: Area): P2 => s.tan ?? [(a.left + a.right) / 2 + s.x * (a.right - a.left) * .5 * .84, a.low + a.tall * s.y];
  const reach = (s: Shell, a: Area) => (s.kind === 'year' ? Math.min((a.right - a.left) * .5 * .80, a.tall * 1.12, .20) : s.kind === 'crystal' ? Math.min(s.s * a.unit, a.tall * .52) : s.s * a.unit);

  // the brightest four light the snow, the roofs and the glass
  const lampAt = new Float32Array(8), lampCol = new Float32Array(12), total: V = [0, 0, 0];
  let live: { shell: Shell; born: number }[] = [];

  function burning(T: number, clock: number, still: boolean): { shell: Shell; age: number }[] {
    if (still) return PORTRAIT;
    const out: { shell: Shell; age: number }[] = [];
    if (T > -2 && T < LAST) for (const s of PROGRAMME) { const age = T - s.at; if (age > -(s.rise ?? .9) && age < KINDS[s.kind].life + 2.4) out.push({ shell: s, age }); }
    for (const l of live) out.push({ shell: l.shell, age: clock - l.born });
    return out;
  }
  const brightness = (s: Shell, age: number) => {
    if (age < 0) return 0;
    const { life, lit } = KINDS[s.kind], up = Math.min(1, age / .07), long = s.kind === 'willow' || s.kind === 'year' || s.kind === 'crystal' ? .34 : .16;
    return (s.power ?? 1) * up * lit * Math.min(1.1, s.s + .15) * (s.far ? .10 : s.quiet ? .45 : 1) * (Math.exp(-age * 3.4) + long * Math.max(0, 1 - age / life) ** 1.4);
  };
  function light(list: { shell: Shell; age: number }[], a: Area | null, flash: number) {
    lampAt.fill(0); lampCol.fill(0); total.fill(0);
    if (!a) return;
    const best = list.map(({ shell, age }) => ({ shell, age, e: brightness(shell, age) })).filter((l) => l.e > .004).sort((x, y) => y.e - x.e).slice(0, 4);
    best.forEach(({ shell, age, e }, i) => {
      const turn = Math.min(1, age / 1.1), [x, y] = middle(shell, a); lampAt[i * 2] = x; lampAt[i * 2 + 1] = y;
      for (let c = 0; c < 3; c++) { const v = (shell.a[c] * (1 - turn) + shell.b[c] * turn) * .82 + .18; lampCol[i * 3 + c] = v * e; total[c] += v * e; }
    });
    if (flash > 0) { // midnight itself
      lampAt[6] = 0; lampAt[7] = .06;
      [1, .72, .36].forEach((v, c) => { lampCol[9 + c] = v * flash; total[c] += v * flash; });
    }
  }

  const v2 = (p: Prog, n: string, x: number, y: number) => gl.uniform2f(p.u(n), x, y);
  function screen(p: Prog, o: Sky, open: boolean) {
    gl.useProgram(p.p);
    gl.uniform4f(p.u('uProj'), o.proj[0], o.proj[1], o.proj[2], o.proj[3]); v2(p, 'uRes', o.W, o.H);
    gl.uniform4f(p.u('uGlobe'), o.globe.cx, o.globe.cy, o.globe.r, o.k); gl.uniform3f(p.u('uCentre'), o.centre.x, o.centre.y, o.centre.r);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sky); gl.uniform1i(p.u('uSky'), 0); gl.uniform1f(p.u('uOpen'), open ? 1 : 0);
  }
  let said = -99;

  return {
    lampAt, lampCol, total,
    /** a rocket of one's own, towards this view angle; or a quiet one somewhere */
    launch(clock: number, tan: P2 | null, own = false) {
      const kinds: Kind[] = own ? ['peony', 'mum', 'willow', 'crackle', 'palm', 'crystal'] : ['peony', 'willow', 'mum'];
      const cols: [V, V][] = [[GOLD, AMBER], [RUBY, GOLD], [WARM, GOLD], [GREEN, WARM], [ICE, WARM]], pick = cols[Math.floor(dice() * cols.length)];
      const kind = kinds[Math.floor(dice() * kinds.length)], rise = own ? .62 : .95;
      if (live.length > 9) live.shift();
      live.push({ born: clock + rise, shell: { at: 0, kind, x: dice() * 1.7 - .85, y: .3 + dice() * .5, s: own ? .62 + dice() * .22 : .40 + dice() * .16, a: pick[0], b: pick[1], rise, seed: dice() * 50, tan: tan ?? undefined, quiet: !own } });
    },
    /** the first one, which lights the scene when the card opens: the rocket has already climbed to `tan` */
    opening(clock: number, tan: P2, front: boolean) {
      live.push({ born: clock, shell: { at: 0, kind: 'mum', x: 0, y: 0, s: 1.05, a: WARM, b: GOLD, rise: 0, seed: 3, tan, power: 1.7, front } },
        { born: clock + .06, shell: { at: 0, kind: 'willow', x: 0, y: 0, s: 1.15, a: GOLD, b: AMBER, rise: 0, seed: 8, tan, power: .8, front } });
    },
    /** the great one, for the real midnight */
    finale(clock: number) {
      live = PROGRAMME.filter((s) => s.kind !== 'crystal').map((shell) => ({ shell, born: clock + shell.at }));
    },
    busy: (T: number, clock: number) => (T > -1 && T < LAST) || live.some((l) => clock - l.born < KINDS[l.shell.kind].life + .4) || count > 0,
    get free() { return live.length === 0; },
    /** when the present `i` fires: seconds since, or -1 */
    fired(i: number, T: number, clock: number) {
      let since = -1;
      for (const { shell, age } of burning(T, clock, false)) if (shell.from === i) { const s = age + (shell.rise ?? .9); if (s >= 0 && s < 1.2) since = s; }
      return since;
    },
    step(dt: number, T: number, clock: number, tell: Bang, only = false) {
      if (!only) this.listen(dt, T, clock, tell);
      let n = 0;
      for (let i = 0; i < count; i++) {
        const q = i * 6, left = embers[q + 4] - dt; if (left <= 0) continue;
        const slow = Math.exp(-dt * 3.2), vx = embers[q + 2] * slow, vy = embers[q + 3] * slow + 210 * dt;
        embers.set([embers[q] + vx * dt, embers[q + 1] + vy * dt, vx, vy, left, embers[q + 5]], n * 6); n++;
      }
      count = n;
    },
    listen(dt: number, T: number, clock: number, tell: Bang) {
      live = live.filter((l) => clock - l.born < KINDS[l.shell.kind].life + 2.4);
      const hear = (s: Shell, was: number, now: number) => {
        const loud = s.s * (s.quiet ? .3 : 1); if (s.far) return;
        if (was < -(s.rise ?? .9) && now >= -(s.rise ?? .9)) tell('rocket', loud);
        if (was < 0 && now >= 0) tell('boom', loud);
        if (s.kind === 'crackle' && was < 1.0 && now >= 1.0) tell('crackle', loud);
      };
      if (T > said && T - said < .5) for (const s of PROGRAMME) hear(s, said - s.at, T - s.at);
      said = T;
      for (const l of live) hear(l.shell, clock - dt - l.born, clock - l.born);
    },
    /** the sparkler is here (css px): it throws `n` sparks, `size` times as far */
    spray(x: number, y: number, n: number, size: number) {
      for (let i = 0; i < n && count < MAX; i++) {
        const a = dice() * 6.2832, v = (50 + 190 * dice() ** 1.5) * size;
        embers.set([x + (dice() - .5) * 2, y + (dice() - .5) * 2, Math.cos(a) * v, Math.sin(a) * v - 26 * size, .14 + dice() * .42, dice()], count++ * 6);
      }
    },
    light(o: Sky, T: number, clock: number, still: boolean, flash: number) { const list = burning(T, clock, still); light(list, list.length || flash > 0 ? area(o) : null, flash); },
    /** into the scene, before the glass: `fine` 0..1 is how many of the sparks this device can hold; `gifts` where presents lie, as view angles */
    draw(o: Sky, T: number, clock: number, still: boolean, fine: number, gifts: (P2 | null)[]) {
      const list = burning(T, clock, still); if (!list.length) return;
      const a = area(o), px = o.proj[0] * o.W * .5; // buffer px per unit of view angle
      gl.enable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(false);
      // smoke first, lit by whatever burns now
      screen(P.smoke, o, true); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      gl.bindVertexArray(empty);
      gl.uniform2fv(P.smoke.u('uLampAt'), lampAt); gl.uniform3fv(P.smoke.u('uLampCol'), lampCol);
      for (const { shell, age } of list) {
        if (age < .12 || shell.kind === 'year' || shell.far) continue;
        const life = KINDS[shell.kind].life + 2.4, f = Math.min(1, (age - .12) / .5) * Math.max(0, 1 - age / life) ** 1.5; if (f < .01) continue;
        const [x, y] = middle(shell, a), R = reach(shell, a);
        gl.uniform4f(P.smoke.u('uAt'), x + age * .006, y - .02 * R + age * .0015, R * (.62 + .16 * age), shell.at * 3.7 + (shell.seed ?? 0)); gl.uniform1f(P.smoke.u('uAlpha'), f * (shell.quiet ? .10 : .20));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
      for (const { shell, age } of list) {
        const K = KINDS[shell.kind], c = middle(shell, a), R = reach(shell, a), seed = shell.seed ?? shell.at;
        const rise = shell.rise ?? .9;
        if (age < .45 && !still && rise > 0) {                                  // on its way up, and its trail
          const gift = shell.from !== undefined ? gifts[shell.from] : null, from: P2 = gift ?? [c[0] * .72, a.low - .02];
          screen(P.rocket, o, !gift); if (gift) gl.disable(gl.DEPTH_TEST);
          gl.uniform4f(P.rocket.u('uPath'), from[0], from[1], c[0], c[1]); gl.uniform4f(P.rocket.u('uTime'), age + rise, rise, seed, px);
          gl.uniform3f(P.rocket.u('uCol'), 2.6, 1.5, .62); gl.uniform1f(P.rocket.u('uWide'), Math.max(1.3, 1.7 * o.k) * (shell.far ? .5 : 1)); gl.uniform1f(P.rocket.u('uUnit'), a.unit);
          gl.bindVertexArray(empty); gl.drawArrays(gl.POINTS, 0, shell.far ? 24 : 130);
          gl.enable(gl.DEPTH_TEST);
        }
        if (age < 0 || age > K.life) continue;
        const set = sets[shell.kind], n = shell.kind === 'year' || shell.kind === 'crystal' ? set.n : Math.round(set.n * fine * (shell.far ? .42 : 1));
        for (const p of [P.burst, P.head]) {
          screen(p, o, !shell.front);
          gl.uniform4f(p.u('uAt'), c[0], c[1], R, age); gl.uniform4f(p.u('uMove'), K.k, K.g * R * 1.6 + K.g * .012, K.life, K.tail);
          gl.uniform3f(p.u('uA'), ...shell.a); gl.uniform3f(p.u('uB'), ...shell.b);
          gl.uniform4f(p.u('uLook'), K.w * Math.max(.75, Math.min(1.6, o.k * .72 + R * px / 420)) * (shell.far ? .72 : 1), K.hot * (shell.quiet ? .7 : shell.far ? .8 : 1), px, K.seg);
          gl.uniform4f(p.u('uKind'), shell.kind === 'crackle' ? 1 : 0, shell.kind === 'year' ? .62 : 0, seed, shell.kind === 'year' || shell.kind === 'crystal' ? 1 : 0);
          if (p === P.burst) { gl.bindVertexArray(set.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (K.seg + 1) * 2, n); }
          else { gl.bindVertexArray(set.pts); gl.drawArrays(gl.POINTS, 0, n); }
        }
      }
      gl.bindVertexArray(null); gl.depthMask(true);
    },
    /** over the finished picture: the sparkler's sparks */
    sparks(o: Sky, tips: { x: number; y: number; glow: number; size: number }[]) {
      if (!count && !tips.length) return;
      const p = P.ember; gl.useProgram(p.p); gl.enable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.blendFunc(gl.ONE, gl.ONE);
      gl.uniform3f(p.u('uView'), o.width, o.height, o.k);
      const lights = tips.filter((t) => t.glow > .01).flatMap((t) => [t.x, t.y, 0, 0, t.glow, -t.size]), n = lights.length / 6;
      gl.bindBuffer(gl.ARRAY_BUFFER, eBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array([...embers.subarray(0, Math.min(count, MAX - n) * 6), ...lights]));
      gl.bindVertexArray(eVao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.min(count, MAX - n) + n); gl.bindVertexArray(null);
    },
    whereIs(kind: Kind, o: Sky): P2 { return middle(PROGRAMME.find((q) => q.kind === kind)!, area(o)); },
    /** for a picture: a sparkler caught mid-burn at `tip`. Returns what puts the live sparks back */
    pose(tip: { x: number; y: number; size: number } | null) {
      const was = embers.slice(), n = count; count = 0;
      if (tip) for (let i = 0; i < 9; i++) { this.spray(tip.x, tip.y, 9, tip.size); this.step(.03, -99, 0, () => {}, true); }
      return () => { embers.set(was); count = n; };
    },
    calm() { live = []; count = 0; said = -99; },
  };
}
