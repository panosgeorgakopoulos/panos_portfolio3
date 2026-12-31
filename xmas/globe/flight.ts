// Santa's visit. He comes out of the night, flies one lap and a half round the globe (behind the village through
// the glass, then in front of it) and leaves a few presents in the snow. Nothing else in the scene moves for him.
// sleigh.bin: three small meshes (reindeer, sleigh, present) with their light occlusion baked into the vertices.
import * as S from './shaders';

type V = [number, number, number];
type Prog = { p: WebGLProgram; u: (n: string) => WebGLUniformLocation | null };
type Mesh = { vao: WebGLVertexArrayObject; n: number; scale: number };
export type View = { W: number; H: number; k: number; proj: number[]; exposure: number; warm: number; left: number; right: number };
export type Bell = (event: 'hoof' | 'clink' | 'gift' | 'pen' | 'landed' | 'left', strength: number) => void;

const SIZE = .235, GAP = 1.42, GROUND = -1.22, G = 2.7;
// centre line of the flight; x right, y up, z towards the viewer, globe of radius one at the origin
const COURSE: V[] = [[3.4, 2.5, -6.4], [2.0, 1.45, -4.0], [.80, .72, -2.3], [-.45, .50, -1.75], [-1.20, .42, -.85], [-1.27, .30, .45], [-.62, .16, 1.38], [.50, .20, 1.42], [1.24, .44, .62], [1.26, .74, -.70], [.45, .98, -1.85], [-.9, 1.32, -2.9], [-2.3, 1.95, -4.6], [-4.2, 3.0, -7.4]];
// where presents come to lie: x, z, size, turn, paper, moment of release (as distance along the course, 0..1), flight time
const GIFTS: { x: number; z: number; s: number; turn: number; paper: V; at: number; time: number; glass?: boolean }[] = [
  { x: -.80, z: .95, s: .150, turn: .5, paper: [.42, .012, .018], at: .485, time: .95 },
  { x: .81, z: .97, s: .165, turn: -.45, paper: [.012, .13, .075], at: .72, time: .62, glass: true },
  { x: -.955, z: .74, s: .105, turn: -.3, paper: [.72, .70, .64], at: .455, time: 1.05 },
  { x: 1.24, z: .52, s: .19, turn: .35, paper: [.42, .012, .018], at: .635, time: 1.05 },
  { x: -1.30, z: .50, s: .20, turn: .2, paper: [.02, .075, .26], at: .43, time: 1.1 },
  { x: 1.50, z: .80, s: .125, turn: -.7, paper: [.72, .70, .64], at: .615, time: 1.15 },
];
const HIT: V = [.44, .85, .47]; // on the glass, a hand's breadth off its top

const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const noise = (i: number) => { const x = Math.sin(i * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };

const N = 700;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (a: number, b: number, v: number) => { const x = Math.max(0, Math.min(1, (v - a) / (b - a))); return x * x * (3 - 2 * x); };
const look = (xs: Float32Array, v: number) => { let a = 0, b = N - 1; while (b - a > 1) { const m = (a + b) >> 1; if (xs[m] <= v) a = m; else b = m; } return a + Math.max(0, Math.min(1, (v - xs[a]) / (xs[b] - xs[a] || 1))); };
const pick = (xs: ArrayLike<number>, f: number) => { const i = Math.min(N - 2, Math.floor(f)); return xs[i] + (xs[i + 1] - xs[i]) * (f - i); };
/** A course as tables: position by distance, distance by time. `pace` gives the speed at a point, `s` along the way. */
function route(knots: V[], pace: (p: V, s: number, knot: (k: number) => number) => number) {
  const table: V[] = [], reach = new Float32Array(N), when = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const f = (i / (N - 1)) * (knots.length - 1.0001), k = Math.floor(f), t = f - k;
    const at = (j: number) => knots[Math.max(0, Math.min(knots.length - 1, j))], a = at(k - 1), b = at(k), c = at(k + 1), d = at(k + 2);
    table.push([0, 1, 2].map((q) => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3)) as V);
    if (i) reach[i] = reach[i - 1] + Math.hypot(...add(table[i], table[i - 1], -1));
  }
  const knot = (k: number) => pick(reach, (k / (knots.length - 1)) * (N - 1));
  for (let i = 1; i < N; i++) when[i] = when[i - 1] + (reach[i] - reach[i - 1]) / pace(table[i], (reach[i] + reach[i - 1]) / 2, knot);
  const LENGTH = reach[N - 1];
  /** distance flown by the first reindeer */
  const flown = (t: number) => (t < when[N - 1] ? pick(reach, look(when, Math.max(0, t))) : LENGTH + (t - when[N - 1]) * 2.5);
  const time = (s: number) => pick(when, look(reach, s));
  function place(s: number): { p: V; f: V } {
    if (s >= LENGTH) { const f = unit(add(table[N - 1], table[N - 3], -1)); return { p: add(table[N - 1], f, s - LENGTH), f }; }
    if (s <= 0) { const f = unit(add(table[2], table[0], -1)); return { p: add(table[0], f, s), f }; }
    const i = look(reach, s), a = Math.min(N - 2, Math.floor(i)), t = i - a;
    return { p: add(table[a], add(table[a + 1], table[a], -1), t), f: unit(add(table[Math.min(N - 1, a + 6)], table[Math.max(0, a - 6)], -1)) };
  }
  /** a frame riding the course: forward, up (leaning into the turn), right */
  function ride(s: number, side = 0, up = 0) {
    const { p, f } = place(s), a = place(s - .15).f, b = place(s + .15).f;
    const r0 = unit(cross(f, [0, 1, 0])), turn = (b[0] - a[0]) * r0[0] + (b[2] - a[2]) * r0[2];
    const u = unit(add(cross(r0, f), r0, Math.max(-.5, Math.min(.5, turn * 1.1)))), r = cross(f, u);
    return { p: add(add(p, r, side), u, up), f, u, r };
  }
  return { LENGTH, end: when[N - 1], flown, time, place, ride, knot };
}
type Route = ReturnType<typeof route>;
const visit = route(COURSE, (p) => (p[2] > 0 ? 1.75 : p[2] > -2.5 ? 2.1 : 2.1 + (-2.5 - p[2]) * .5)); // a little slower before the viewer
export const FLIGHT = visit.end + SIZE * (1.75 + 3 * GAP) / 2.5;
type Frame = ReturnType<Route['ride']>;
const point = (m: Frame, x: number, y: number, z: number, s: number): V => add(add(add(m.p, m.f, x * s), m.u, y * s), m.r, z * s);
const matrix = (m: { p: V; f: V; u: V; r: V }, s: number) => new Float32Array([...m.f.map((v) => v * s), 0, ...m.u.map((v) => v * s), 0, ...m.r.map((v) => v * s), 0, ...m.p, 1]);

const TEAM = [{ d: 0, z: 0 }, { d: 1, z: -.36 }, { d: 1, z: .36 }, { d: 2, z: -.36 }, { d: 2, z: .36 }]; // Rudolph leads
const SLEIGH = 1.75 + 2 * GAP; // how far the sleigh hangs back, in sizes
// a release happens where the sack is, so every fall is known before he starts
const falls = GIFTS.map((g) => {
  const s = g.at * visit.LENGTH, t0 = visit.time(s), from = point(visit.ride(s - SLEIGH * SIZE), -.5, 1.3, 0, SIZE);
  const to: V = [g.x, GROUND + g.s * .31, g.z], first = g.glass ? HIT.map((v) => v * (1 + g.s * .5)) as V : to;
  const throw_ = (a: V, b: V, T: number): V => [(b[0] - a[0]) / T, (b[1] - a[1]) / T + G * T / 2, (b[2] - a[2]) / T];
  return { ...g, t0, from, to, first, v: throw_(from, first, g.time), v2: throw_(first, to, 1.12), end: t0 + g.time + (g.glass ? 1.12 : 0) };
});
export const LANDED = Math.max(...falls.map((f) => f.end)) + .3;

/** Where he may land: a point on the snow, half the width seen there, and whether that is beside the globe. */
export type Strip = { x: number; z: number; half: number; beside: boolean };
const HOLD = 1.35; // he stands, waves, and is off again
/** Down in one long turn round the globe, a slide through the snow, a stop, and up. */
function landing({ x, z, half, beside }: Strip) {
  const size = Math.min(SIZE * .7, half * 2 * .74 / 5.6), w = Math.max(half, size * 3.4), lead = x + size * 2.55, y = GROUND + .012;
  const round: V[] = beside
    ? [[1.6, .42, .9], [2.6, .40, .1], [2.9, .30, -1.2], [2.0, .05, -2.0], [1.05, -.25, -1.75], [x - w - .1, -.62, z - .75]]
    : [[1.27, .34, .55], [1.24, .40, -.8], [.35, .38, -1.9], [-.75, .22, -1.7], [-1.36, -.02, -.45], [-1.42, -.42, mix(.8, z, .2)]];
  const knots: V[] = [[-4.2, 2.7, -6.8], [-2.5, 1.55, -3.6], [-1.42, .80, -.9], [-1.18, .46, .75], [-.42, .28, 1.42], [.62, .27, 1.42], ...round,
    [x - w - size * 1.5, GROUND + .30, z - .2], [x - w + size * .1, y + .012, z], [x - size, y, z], [lead, y, z], [lead + size * 1.5, y, z],
    [x + w + size * 2, GROUND + .24, z - .12], [x + w + size * 5 + .5, .1, z - 1.0], [x + w + 2.0, 1.2, z - 3.4], [x + w + 2.2, 2.9, -6.5]];
  let stop = 0, down = 0;
  const r = route(knots, (p, s, knot) => {
    stop ||= knot(15); down ||= knot(13);
    const cruise = p[2] < -2.5 ? 2.6 + (-2.5 - p[2]) * .5 : 2.5;
    return Math.min(cruise, Math.sqrt(2 * (s < stop ? 1.9 : 2.8) * Math.abs(s - stop)) + .05);
  });
  const halt = r.time(stop), touch = r.time(down), start = r.time(r.knot(3.6)), shrink = [r.knot(9), r.knot(12.5)];
  return {
    ...r, halt, touch, start,
    /** beside the globe nothing stands between him and the viewer, however deep the strip lies */
    near: beside ? (p: V) => p[2] > 0 || (p[0] > 1.15 && p[2] > z - .7) : undefined, off: halt + HOLD, over: r.end + HOLD + .6,
    size: (s: number) => mix(SIZE, size, smooth(shrink[0], shrink[1], s)),
    /** the clock stands still while he does */
    clock: (t: number) => (t < halt ? t : t < halt + HOLD ? halt : t - HOLD),
  };
}

export type Flight = ReturnType<typeof createFlight>;
export const PROGRAMS: [string, string][] = [[S.SLEIGH_VS, S.SLEIGH_FS], [S.DUST_VS, S.DUST_FS], [S.REIN_VS, S.REIN_FS], [S.FULL_VS, S.PANE_FS], [S.SHADE_VS, S.SHADE_FS]];
export function createFlight(gl: WebGL2RenderingContext, data: ArrayBuffer, prog: (vs: string, fs: string) => Prog, hdr: boolean) {
  const size = new DataView(data).getUint32(0, true), base = 4 + size;
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, size))) as Record<string, { scale: number; verts: number; tris: number; at: number }>;
  const mesh = (name: string): Mesh => {
    const h = head[name], vao = gl.createVertexArray()!, vb = gl.createBuffer(), ib = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(data, base + h.at, h.verts * 16), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(data, base + h.at + h.verts * 16, h.tris * 6), gl.STATIC_DRAW);
    ([[3, gl.SHORT, true, 0], [1, gl.SHORT, false, 6], [3, gl.BYTE, true, 8], [1, gl.UNSIGNED_BYTE, true, 11], [3, gl.UNSIGNED_BYTE, true, 12]] as const)
      .forEach(([n, type, norm, off], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, type, norm, 16, off); });
    gl.bindVertexArray(null);
    return { vao, n: h.tris * 3, scale: h.scale };
  };
  const deer = mesh('deer'), sleigh = mesh('sleigh'), gift = mesh('gift');
  const P = { mesh: prog(S.SLEIGH_VS, S.SLEIGH_FS), dust: prog(S.DUST_VS, S.DUST_FS), rein: prog(S.REIN_VS, S.REIN_FS), pane: prog(S.FULL_VS, S.PANE_FS), shade: prog(S.SHADE_VS, S.SHADE_FS) };
  const empty = gl.createVertexArray()!;
  const stream = (sizes: number[], floats: number) => {
    const vao = gl.createVertexArray()!, buf = gl.createBuffer()!, stride = sizes.reduce((a, b) => a + b, 0);
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, floats * 4, gl.DYNAMIC_DRAW);
    let off = 0; sizes.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, off * 4); off += n; });
    gl.bindVertexArray(null);
    return { stride, draw(mode: number, d: number[]) { if (!d.length) return; gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(d)); gl.drawArrays(mode, 0, d.length / stride); } };
  };
  const DUST = 170, dots = stream([4, 4], (DUST + 8) * 8), reins = stream([3, 3, 1], 4000);

  // what flies in front of the glass is drawn smooth-edged on its own small pane, then laid over the picture
  let pane: { w: number; h: number; ms: WebGLFramebuffer; out: WebGLFramebuffer; tex: WebGLTexture; rb: WebGLRenderbuffer[] } | null = null;
  const drop = () => { if (pane) { gl.deleteFramebuffer(pane.ms); gl.deleteFramebuffer(pane.out); gl.deleteTexture(pane.tex); pane.rb.forEach((r) => gl.deleteRenderbuffer(r)); pane = null; } };
  function room(w: number, h: number) {
    if (pane && pane.w >= w && pane.h >= h) return pane;
    w = Math.ceil(Math.max(w, pane?.w ?? 0) / 128) * 128; h = Math.ceil(Math.max(h, pane?.h ?? 0) / 128) * 128;
    drop();
    const samples = Math.min(4, (gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA8, gl.SAMPLES) as Int32Array)[0] ?? 0);
    const ms = gl.createFramebuffer()!, out = gl.createFramebuffer()!, tex = gl.createTexture()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, ms);
    const rb = ([[gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]] as const).map(([f, at]) => {
      const r = gl.createRenderbuffer()!; gl.bindRenderbuffer(gl.RENDERBUFFER, r);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, f, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); return r;
    });
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, out); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return pane = { w, h, ms, out, tex, rb };
  }
  function screen(p: V, o: View): [number, number] {
    const qy = p[1] - .55, qz = p[2] - 7.2, d = -.0926 * qy - .9957 * qz, y = .9957 * qy - .0926 * qz;
    return [((o.proj[0] * p[0] + o.proj[1] * d) / d * .5 + .5) * o.W, ((o.proj[2] * y + o.proj[3] * d) / d * .5 + .5) * o.H];
  }
  function layered(points: V[], pad: number, o: View, draw: () => void) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const p of points) {
      const [x, y] = screen(p, o), m = pad * o.proj[2] * o.H * .5 / Math.max(1, -.0926 * (p[1] - .55) - .9957 * (p[2] - 7.2));
      x0 = Math.min(x0, x - m); x1 = Math.max(x1, x + m); y0 = Math.min(y0, y - m); y1 = Math.max(y1, y + m);
    }
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0));
    const w = Math.min(o.W, Math.ceil(x1)) - x0, h = Math.min(o.H, Math.ceil(y1)) - y0;
    if (w < 2 || h < 2) return;
    const r = room(w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, r.ms); gl.viewport(-x0, -y0, o.W, o.H);
    gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, w, h);
    gl.depthMask(true); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    draw();
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, r.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, r.out);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(x0, y0, w, h);
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(P.pane.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, r.tex);
    gl.uniform1i(P.pane.u('uTex'), 0); gl.uniform2f(P.pane.u('uPart'), w / r.w, h / r.h);
    gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.viewport(0, 0, o.W, o.H);
  }

  let t = -1, beat = 0, said = 0; // -1: not here
  let fired: (i: number) => number = () => -1;
  const use = (p: Prog, o: View) => { gl.useProgram(p.p); gl.uniform4f(p.u('uProj'), o.proj[0], o.proj[1], o.proj[2], o.proj[3]); };
  const solid = () => { gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); };
  function body(m: Mesh, at: Float32Array) {
    const u = P.mesh.u; gl.uniformMatrix4fv(u('uM'), false, at); gl.uniform1f(u('uScale'), m.scale);
    gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
  }
  function begin(o: View, over: boolean) {
    solid(); use(P.mesh, o);
    const u = P.mesh.u;
    gl.uniform1f(u('uOver'), over ? 1 : 0); gl.uniform1f(u('uExposure'), o.exposure); gl.uniform1f(u('uWarm'), 0); gl.uniform1f(u('uGround'), -9);
    gl.uniform1f(u('uStride'), 0); gl.uniform1f(u('uWave'), 0); gl.uniform1f(u('uRed'), 0); gl.uniform1f(u('uGait'), 0);
  }

  /** a shadow on the snow, as a soft ellipse */
  function shade(o: View, x: number, z: number, size: number, alpha: number) {
    if (alpha < .02) return;
    gl.enable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    use(P.shade, o); gl.uniform4f(P.shade.u('uAt'), x, GROUND + .004, z, size); gl.uniform1f(P.shade.u('uAlpha'), alpha);
    gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function train(o: View, front: boolean, way: Route, t: number, SIZE: number, now = t, clock = (v: number) => v, near = (p: V) => p[2] > 0) {
    const { ride, flown } = way, SLEIGH_ = SLEIGH * SIZE;
    const s = flown(t), speed = (flown(t + .02) - flown(t - .02)) / .04, gait = Math.min(1, speed / .9), stride = s * .25 / SIZE;
    const carriage = ride(s - SLEIGH_), mine = (m: { p: V }) => near(m.p) === front;
    const team = TEAM.map((q, i) => { const ph = stride + i * .17 + (q.d ? 0 : .3); return { ph, m: ride(s - (q.d * GAP + .7) * SIZE, q.z * SIZE, gait * .045 * SIZE * (1 + Math.sin(6.283 * ph + 1))) }; });
    const lamp = point(carriage, 1.13, .86, 0, SIZE), low = 1 - smooth(.05, .7, carriage.p[1] - GROUND);
    const some = team.some((d) => mine(d.m)) || mine(carriage);
    const dust: number[] = [], powder: number[] = [];
    for (let i = 0; i < DUST; i++) {
      // each grain is born behind the runners and sinks while it goes out
      const rate = 85, k = Math.floor(now * rate) - i, age = now - k / rate, born = clock(k / rate), life = 1.1 + noise(k) * .9;
      if (k < 0 || age > life) continue;
      const v = (flown(born + .02) - flown(born)) / .02; if (v < .25) continue;     // none while he stands
      const m = ride(flown(born) - SLEIGH_), a = 1 - age / life, spread = .35 + age * .6;
      const p = add(point(m, -.8, .25 + (noise(k + .3) - .5) * spread * 1.6, (noise(k + .7) - .5) * spread * 1.6, SIZE), [0, -.16 * age * age, 0]);
      if (near(p) !== front) continue;
      if (m.p[1] < GROUND + .06) {
        // on the ground the runners throw up powder
        const b = Math.max(0, 1 - age / .7) * Math.min(1, v / 1.2), up = age * (.5 + noise(k + .2) * .7) - age * age * 1.5;
        if (b > .02 && up > -.01) { const q = add(point(m, .9 - noise(k + .5) * 1.7, 0, (noise(k + .7) > .5 ? 1 : -1) * (.33 + age * .8), SIZE), [0, .01 + up * SIZE * 2.2, 0]); powder.push(...q, SIZE * (.22 + age * .5), .80, .84, .94, b * .5); }
        continue;
      }
      const tw = a * a * (.45 + .55 * Math.sin(age * 14 + k)) * 1.1; if (tw > 0) dust.push(...p, .026 + .03 * noise(k + .1), 1, .72, .36, tw);
    }
    if (front && low > 0) {
      for (const d of team) if (mine(d.m)) shade(o, d.m.p[0] + .1 * SIZE, d.m.p[2], .42 * SIZE, .55 * low);
      if (mine(carriage)) shade(o, carriage.p[0] + .1 * SIZE, carriage.p[2], .95 * SIZE, .6 * low);
    }
    if (!some && !dust.length && !powder.length) return;
    const paint = () => {
      begin(o, front);
      const u = P.mesh.u; gl.uniform3f(u('uFire'), ...lamp); gl.uniform1f(u('uGait'), gait); gl.uniform1f(u('uWarm'), o.warm * low);
      team.forEach((d, i) => {
        if (!mine(d.m)) return;
        gl.uniform1f(u('uStride'), d.ph); gl.uniform1f(u('uRed'), i ? 0 : 1);
        const tilt = gait * .07 * Math.cos(6.283 * d.ph + 1), f = unit(add(d.m.f, d.m.u, tilt)), up = unit(cross(d.m.r, f));
        body(deer, matrix({ p: d.m.p, f, u: up, r: d.m.r }, SIZE));
      });
      if (mine(carriage)) { gl.uniform1f(u('uWave'), .15 + .34 * Math.sin(now * 7.5)); body(sleigh, matrix(carriage, SIZE)); }
      // reins from his hands, past every collar on that side
      const strip: number[] = [];
      for (const side of [-1, 1]) {
        const knots: V[] = [point(carriage, .42, .92, side * .1, SIZE), ...[2, 1, 0].map((row) => { const d = team[row ? row * 2 - (side < 0 ? 1 : 0) : 0].m; return point(d, .30, .86, row ? side * .13 : side * .15, SIZE); })];
        for (let i = 0; i < 3; i++) for (let j = 0; j < 6; j++) {
          const at = (q: number): V => { const f = q / 6, p = add(knots[i], add(knots[i + 1], knots[i], -1), f); p[1] -= .10 * SIZE * 4 * f * (1 - f); return p; };
          const a = at(j), b = at(j + 1); if (near(a) !== front) continue;
          const back = add(b, add(b, a, -1));
          strip.push(...a, ...b, 1, ...a, ...b, -1, ...b, ...back, 1, ...a, ...b, -1, ...b, ...back, -1, ...b, ...back, 1);
        }
      }
      use(P.rein, o); gl.uniform2f(P.rein.u('uView'), o.W, o.H); gl.uniform1f(P.rein.u('uPx'), Math.max(1.1, .8 * o.k));
      if (front) gl.uniform4f(P.rein.u('uCol'), .42, .27, .16, 1); else gl.uniform4f(P.rein.u('uCol'), hdr ? .07 : .13, hdr ? .035 : .09, hdr ? .015 : .06, 1);
      reins.draw(gl.TRIANGLES, strip);
      // lights
      gl.enable(gl.BLEND); gl.depthMask(false);
      use(P.dust, o); gl.uniform1f(P.dust.u('uPx'), o.proj[2] * o.H * .5);
      gl.uniform1f(P.dust.u('uVeil'), 1); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); dots.draw(gl.POINTS, powder);
      gl.uniform1f(P.dust.u('uVeil'), 0); gl.blendFunc(gl.ONE, gl.ONE);
      if (mine(carriage)) dust.push(...lamp, .34 * SIZE / .235, 1, .58, .22, .75);
      if (mine(team[0].m)) dust.push(...point(team[0].m, .80, .965, 0, SIZE), .24 * SIZE / .235, 1, .12, .06, .9);
      dots.draw(gl.POINTS, dust);
    };
    if (front) layered([carriage.p, point(carriage, 0, 1.4, 0, SIZE), ...team.flatMap((d) => [d.m.p, point(d.m, .3, 1.5, 0, SIZE)]).filter((p) => p[2] > -.6 || near(p)), ...chunk(dust), ...chunk(powder)], SIZE * 1.12, o, paint);
    else { paint(); }
  }
  const chunk = (d: number[]) => { const out: V[] = []; for (let i = 0; i < d.length; i += 40) out.push([d[i], d[i + 1], d[i + 2]]); return out; };

  function presents(o: View) {
    const lie: [number, () => void][] = []; // all the shadows first, then the presents from the farthest to the nearest
    for (const [i, f] of falls.entries()) {
      const edge = (Math.abs(f.x) + f.s * .62) * 7.2 / (7.2 - f.z);
      if (t < f.t0 || edge > (f.x < 0 ? o.left : o.right)) continue;
      let q = t - f.t0, p: V, spin = 0, squash = 0;
      const rest = t >= f.end;
      if (rest) { p = f.to; const a = t - f.end; squash = a < .5 ? Math.sin(a * 13) * Math.exp(-a * 9) * .16 : 0;
        const h = fired(i); // the rocket leaves: it crouches, jumps and settles
        if (h >= 0) { squash = Math.sin(h * 15) * Math.exp(-h * 5) * .30; p = [p[0], p[1] + f.s * .62 * Math.max(0, Math.sin(Math.min(1, h / .42) * Math.PI)), p[2]]; } }
      else {
        let from = f.from, v = f.v, left = f.end - t;
        if (f.glass && q > f.time) { q -= f.time; from = f.first; v = f.v2; }
        p = [from[0] + v[0] * q, from[1] + v[1] * q - G * q * q / 2, from[2] + v[2] * q]; spin = left;
      }
      const grow = Math.min(1, (t - f.t0) * 5), s = f.s * (.55 + .45 * grow), near = rest ? 1 : Math.max(0, 1 - (p[1] - f.to[1]) / .8);
      const a = f.turn + spin * 3.1, b = spin * 2.3 + (rest ? .09 * Math.sign(f.x) : 0), ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      const right: V = [sa, 0, ca], fw: V = [ca * cb, sb, -sa * cb], up = cross(right, fw);
      shade(o, f.x + f.s * .16, f.z - .01, f.s * (.95 + .5 * (1 - near)), .62 * near);
      lie.push([p[2], () => layered([p], f.s * 1.15, o, () => {
        begin(o, true);
        const u = P.mesh.u; gl.uniform3f(u('uFire'), 9, 9, 9); gl.uniform3f(u('uPaper'), ...f.paper); gl.uniform1f(u('uGround'), GROUND); gl.uniform1f(u('uWarm'), o.warm);
        body(gift, matrix({ p, f: fw, u: up.map((c) => c * (1 - squash)) as V, r: right }, s));
      })]);
    }
    for (const [, put] of lie.sort((a, b) => a[0] - b[0])) put();
  }

  let path: ReturnType<typeof landing> | null = null, l = -1, pen = 0, wait = false; // the second visit, when he lands
  const landed = () => path !== null && l >= 0 && l < path.over && !(wait && t < FLIGHT);
  function second(o: View, front: boolean) {
    const at = path!.clock(l); train(o, front, path!, at, path!.size(path!.flown(at)), l, path!.clock, path!.near);
  }
  return {
    /** he sets off; `there` puts the presents in the snow at once */
    start(there = false) { t = there ? 1e3 : 0; beat = 0; said = 0; },
    /** he comes back and lands; the pen runs from 0 to 1 on his way down, and on to 2 as he leaves */
    land(strip: Strip) { path = landing(strip); wait = t >= 0 && t < FLIGHT; l = path.start - 1.2 - (wait ? FLIGHT - t : 0); pen = 0; return path.over; },
    get flying() { return (t >= 0 && t < Math.max(FLIGHT, LANDED)) || (path !== null && l < path.over); },
    get time() { return t; },
    /** seconds since the present `i` sent off a rocket, or -1 */
    set fired(f: (i: number) => number) { fired = f; },
    /** the presents that can be seen: where each lies */
    gifts: (o: View): (V | null)[] => falls.map((f) => ((Math.abs(f.x) + f.s * .62) * 7.2 / (7.2 - f.z) > (f.x < 0 ? o.left : o.right) ? null : [f.to[0], f.to[1] + f.s * .3, f.to[2]])),
    step(dt: number, tell: Bell) {
      const hoof = (at: number, p: V) => { const b = Math.floor(at * 4.2); if (b !== beat) { beat = b; tell('hoof', Math.max(0, Math.min(1, 1.15 - (7.2 - p[2]) / 11)) ** 1.5); } };
      if (path && l < path.over) {
        const was = l, r = path; l += dt;
        if (l >= 0) {
          const at = r.clock(l); if (l < r.halt || l > r.off) hoof(at, r.place(r.flown(at)).p);
          if (was < r.touch && l >= r.touch) tell('landed', 1);
          const v = l < r.off ? Math.max(0, Math.min(1, (l - r.start) / (r.touch + .25 - r.start))) : 1 + Math.min(1, (l - r.off - .3) / .7);
          if (v > pen) { pen = v; tell('pen', v); }
          if (was < r.off + 1.25 && l >= r.off + 1.25) tell('left', 1);
        }
      }
      if (t < 0 || t > 999) return;
      const was = t; t += dt;
      if (t < FLIGHT) hoof(t, visit.place(visit.flown(t) - .4).p);
      for (const f of falls) {
        if (f.glass && was < f.t0 + f.time && t >= f.t0 + f.time) tell('clink', 1);
        if (was < f.end && t >= f.end) tell('gift', said++);
      }
    },
    behind(o: View) { if (t >= 0 && t < FLIGHT) train(o, false, visit, t, SIZE); if (landed()) second(o, false); },
    /** `still`: only what lies in the snow, for the picture to keep */
    before(o: View, still = false) {
      if (t >= 0) presents(o);
      if (still) return;
      if (t >= 0 && t < FLIGHT) train(o, true, visit, t, SIZE);
      if (landed()) second(o, true); else if (t > FLIGHT && pane && pane.w * pane.h > 9e5) drop();
    },
    /** test hooks */
    seek(s: number) { t = s; }, seekLanding(s: number) { l = s; return path && { start: path.start, touch: path.touch, halt: path.halt, off: path.off, over: path.over }; },
  };
}
