// The engine: draws everything inside the canvas and runs the light sequence. The card owns DOM and input.
import * as S from './shaders';
import { createFlakes, FLAKES, AMBIENT } from './snow';
import { buildName, NAME_SPREAD, type NameMesh } from './name';
import { growStar, FLAKE_SIZE } from './star';
import { createFlight, type Flight, type Strip, type View } from './flight';
import { REST, wave } from './figure';

export type Box = { x: number; y: number; w: number; h: number };
/** css px, relative to the canvas' top-left. globe: centre and radius of the glass sphere on screen.
 *  text: the rectangle the `words` mask canvas covers 1:1 (give the canvas the same aspect ratio). */
export type Layout = { width: number; height: number; dpr: number; globe: { cx: number; cy: number; r: number }; text: Box };
type Img = string | HTMLImageElement | ImageBitmap | HTMLCanvasElement;
/** body/arm: same size, registered (url or decoded image). pivot: shoulder as fractions from the top left. */
export type FigureSource = { body: Img; arm: Img; pivot: [number, number] | { x: number; y: number } };
export type GlobeOptions = { name: string; greek?: boolean; still?: boolean; words: HTMLCanvasElement; plates: string; figure: FigureSource };
export type GlobeEvent = 'storm' | 'letter' | 'window' | 'star' | 'settled' | 'hoof' | 'clink' | 'gift' | 'pen' | 'landed' | 'left'; // from hoof on: Santa
export type Stats = { frameMs: number; cpuMs: number; gpuMs: number; scale: number; width: number; height: number; hdr: boolean; t: number; phase: string };
export type Globe = {
  /** swipe or device shake: movement since the last call, css px */
  shake(dx: number, dy: number): void;
  /** end of the gesture: the light sequence starts (called automatically 500 ms after the last shake if omitted) */
  release(): void;
  /** Santa flies past, if the globe has not been touched yet; `there`: he has been, the presents lie in the snow */
  visit?(there?: boolean): void;
  /** Santa comes back and lands at this place on the screen (css px). `pen` runs 0..1 on his way down and to 2 as he leaves; false if he cannot come */
  land?(x: number, y: number): boolean;
  /** how many letters of the wish are written; `Infinity` for all */
  write(count: number): void;
  /** settles once the presents can be drawn, or never will be */
  packed: Promise<unknown>;
  layout(l: Layout): void;
  setWords(c: HTMLCanvasElement): void;
  on(ev: GlobeEvent, fn: (i: number) => void): void;
  /** the finished, lit card as a new w x h canvas; `layout` is in the css px of that picture, `lettering` its ink mask */
  snapshot(w: number, h: number, layout: Layout, lettering: HTMLCanvasElement): HTMLCanvasElement;
  destroy(): void;
  stats?(): Stats;
  /** test hook: hold Santa at t seconds of his flight */
  fly?(t: number, landing?: boolean): unknown;
  /** test hook: jump the sequence to t seconds after release and hold it there (null: run again) */
  seek?(t: number | null): void;
};

type V3 = [number, number, number];
const PLATES = ['core_moon', 'wide_moon', 'core_tree', 'wide_tree', 'core_win_a', 'core_win_b', 'wide_win', 'core_name', 'wide_name', 'core_depth'] as const;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const EYE_Y = .55, UPY = .99570, UPZ = -.09260, FY = -.09260, FZ = -.99570;
const CT = (() => { const qy = -EYE_Y, qz = -7.2, d = qy * FY + qz * FZ; return { x: 0, y: (qy * UPY + qz * UPZ) / d, r: 1 / Math.sqrt(qy * qy + qz * qz - 1) }; })();
const ORDER = [0, 3, 1, 4, 2, 5];     // the order in which the windows wake
const GROUND = -.42, SNOW = -1.22;   // inside the glass, outside it

// ------------------------------------------------------------------ plate description
type Meta = {
  scale: Record<string, number>; near: number; far: number; euclid: number; exposure: number;
  win: V3[]; winCol: V3[]; chimneys: V3[]; bulbs: { p: V3; c: V3 }[]; star: V3;
  figure: { pos: V3; driftTop: number; height: number };
};
/* eslint-disable @typescript-eslint/no-explicit-any */
function readMeta(j: any): Meta {
  const scale: Record<string, number> = {};
  for (const k of PLATES) scale[k] = j.plates?.[k]?.scale ?? j.scales?.[k] ?? 1;
  const depth = j.depth ?? j;
  const win: V3[] = [], winCol: V3[] = [];
  for (let i = 0; i < 6; i++) {
    const g = j.win?.groups?.[i];
    win.push(g?.pos ?? j.windows?.['g' + i]?.[0] ?? [0, -.2, -.4]);
    winCol.push(g?.color ?? [1.55, .9, .3]);          // chroma per unit luminance
  }
  return {
    scale, near: depth.near ?? 5.8, far: depth.far ?? 9.4, euclid: 0, exposure: j.exposure ?? 1, win, winCol,
    chimneys: j.chimneys ?? [], bulbs: (j.bulbs ?? []).slice(0, 120), star: j.star ?? [-.19, .775, -.26],
    figure: { pos: j.figure?.pos ?? [.52, -.41, .05], driftTop: j.figure?.driftTopY ?? -.311, height: j.figure?.visibleHeight ?? .42 },
  };
}

async function bitmap(src: Img, signal: AbortSignal, data = false, premultiply = false): Promise<ImageBitmap | null> {
  try {
    let s: Blob | HTMLImageElement | ImageBitmap | HTMLCanvasElement;
    if (typeof src === 'string') { const r = await fetch(src, { signal }); if (!r.ok) return null; s = await r.blob(); }
    else { if (src instanceof HTMLImageElement) await src.decode(); s = src; }
    return await createImageBitmap(s, { premultiplyAlpha: premultiply ? 'premultiply' : 'none', colorSpaceConversion: data ? 'none' : 'default' });
  } catch { return null; }
}

// ------------------------------------------------------------------ words: sharp, soft and wide blur
function wordMask(src: HTMLCanvasElement, work: HTMLCanvasElement) {
  const k = Math.min(1, 900 / Math.max(1, src.width));
  const w = Math.max(1, Math.round(src.width * k)), h = Math.max(1, Math.round(src.height * k));
  work.width = w; work.height = h;
  const g = work.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.drawImage(src, 0, 0, w, h);
  const img = g.getImageData(0, 0, w, h), d = img.data;
  const a = new Uint8ClampedArray(w * h), t = new Uint8ClampedArray(w * h);
  let any = false;
  for (let i = 0; i < w * h; i++) { a[i] = d[i * 4]; if (a[i] > 40) any = true; }
  const R = Math.max(2, Math.round(w / 260));
  const blur = (s: Uint8ClampedArray, o: Uint8ClampedArray, len: number, stride: number, lines: number, step: number) => {
    for (let l = 0; l < lines; l++) {
      const b = l * step; let sum = 0;
      for (let x = -R; x <= R; x++) sum += s[b + clamp(x, 0, len - 1) * stride];
      for (let x = 0; x < len; x++) { o[b + x * stride] = sum / (2 * R + 1); sum += s[b + Math.min(len - 1, x + R + 1) * stride] - s[b + Math.max(0, x - R) * stride]; }
    }
  };
  blur(a, t, w, 1, h, w); const soft = new Uint8ClampedArray(w * h); blur(t, soft, h, w, w, 1);
  for (let i = 0; i < w * h; i++) { d[i * 4 + 1] = soft[i]; d[i * 4 + 3] = 255; }
  return { img, any };
}

export async function createGlobe(canvas: HTMLCanvasElement, opts: GlobeOptions): Promise<Globe> {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' }) as WebGL2RenderingContext;
  if (!gl) throw new Error('WebGL2 unavailable');
  const base = opts.plates.endsWith('/') ? opts.plates : opts.plates + '/';
  const fig = opts.figure;
  const pivot = Array.isArray(fig.pivot) ? fig.pivot : [fig.pivot.x, fig.pivot.y];

  // ---------------------------------------------------------------- assets
  // a stalled connection must not leave a blank screen: whatever is missing after 20 s counts as lost
  const wait = new AbortController(), limit = setTimeout(() => wait.abort(), 20000), { signal } = wait;
  const [json, plates, body, arm, name, star] = await Promise.all([
    fetch(base + 'plates.json', { signal }).then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
    Promise.all(PLATES.map((p) => bitmap(base + p + '.webp', signal, p === 'core_depth'))),
    bitmap(fig.body, signal, false, true), bitmap(fig.arm, signal, false, true),
    buildName(opts.name, GROUND) as Promise<NameMesh>,
    growStar(opts.name).catch(() => null),
  ]);
  clearTimeout(limit);
  // Santa may come late or not at all; the card does not wait for him
  let sack: ArrayBuffer | null = null, flight: Flight | null = null, called: boolean | null = null, flightHeld = false;
  const late = new AbortController();
  if (plates.some((p) => !p)) { for (const b of [...plates, body, arm]) b?.close(); throw new Error('The village did not load'); }
  const meta = readMeta(json);
  const nLetters = name.letters;
  const figAspect = body ? body.width / body.height : .63;

  // ---------------------------------------------------------------- GL resources (rebuilt after context loss)
  type Prog = { p: WebGLProgram; u: (n: string) => WebGLUniformLocation | null };
  let R: ReturnType<typeof initGL>;

  function initGL() {
    const hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    const head = S.head(hdr);
    const prog = (vs: string, fs: string, varyings?: string[]): Prog => {
      const p = gl.createProgram()!;
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, head + src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) + '\n' + src.slice(0, 200));
        gl.attachShader(p, s);
      }
      if (varyings) gl.transformFeedbackVaryings(p, varyings, gl.INTERLEAVED_ATTRIBS);
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
      const cache = new Map<string, WebGLUniformLocation | null>();
      return { p, u: (n) => { if (!cache.has(n)) cache.set(n, gl.getUniformLocation(p, n)); return cache.get(n)!; } };
    };
    const P = {
      comp: prog(S.FULL_VS, S.COMPOSITE), name: prog(S.NAME_VS, S.NAME_FS), drift: prog(S.DRIFT_VS, S.DRIFT_FS),
      fig: prog(S.SPRITE_VS, S.FIGURE_FS), flake: prog(S.FLAKE_VS, S.FLAKE_FS), glow: prog(S.FLAKE_VS, S.GLOW_FS),
      pts: prog(S.POINT_VS, S.POINT_FS), sim: prog(S.SIM_VS, S.SIM_FS, ['vPos', 'vVel']), snow: prog(S.SNOW_VS, S.SNOW_FS),
      blit: prog(S.FULL_VS, S.BLIT_FS), down: prog(S.FULL_VS, S.DOWN_FS), up: prog(S.FULL_VS, S.UP_FS), final: prog(S.FULL_VS, S.FINAL), out: prog(S.OUT_VS, S.OUT_FS),
    };
    const tex = (src: TexImageSource | ImageData | null, o: { internal?: number; mip?: boolean; nearest?: boolean; raw?: [Uint8Array, number] } = {}) => {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      const internal = o.internal ?? gl.RGBA8;
      if (o.raw) gl.texImage2D(gl.TEXTURE_2D, 0, internal, o.raw[1], o.raw[1], 0, gl.RGBA, gl.UNSIGNED_BYTE, o.raw[0]);
      else if (src) gl.texImage2D(gl.TEXTURE_2D, 0, internal, gl.RGBA, gl.UNSIGNED_BYTE, src);
      else gl.texImage2D(gl.TEXTURE_2D, 0, internal, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      if (o.mip) gl.generateMipmap(gl.TEXTURE_2D);
      const f = o.nearest ? gl.NEAREST : gl.LINEAR;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.mip ? gl.LINEAR_MIPMAP_LINEAR : f);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    const plateTex = PLATES.map((p, i) => tex(plates[i], p === 'core_depth' ? { nearest: true } : { internal: gl.SRGB8_ALPHA8 }));
    const figTex = [body, arm].map((b) => tex(b, { internal: gl.SRGB8_ALPHA8, mip: true }));
    const atlas = tex(name.atlas);
    const starTex = tex(null, star ? { raw: [star, FLAKE_SIZE], mip: true } : {});
    const mask = tex(null);

    const vao = (data: Float32Array, sizes: number[]) => {
      const v = gl.createVertexArray()!, b = gl.createBuffer()!;
      gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const stride = sizes.reduce((a, c) => a + c, 0);
      let off = 0;
      sizes.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, off * 4); off += n; });
      gl.bindVertexArray(null);
      return { v, n: data.length / stride };
    };
    const nameVao = vao(name.verts, [3, 3, 2, 3]), drift = vao(name.drift, [3, 3, 1]), shadow = vao(name.shadow, [3, 3, 1]);
    const bulbs = vao(new Float32Array(meta.bulbs.flatMap((b, i) => [...b.p, (i * .618) % 1, ...b.c, .026])), [4, 4]);
    const smoke = vao(new Float32Array(meta.chimneys.flatMap((c, i) => Array.from({ length: 12 }, (_, k) => [c[0], c[1] + .012, c[2], (k / 12 + i * .37) % 1, 1, 1, 1, .058]).flat())), [4, 4]);
    const empty = gl.createVertexArray()!;
    const flakes = createFlakes(gl, P.sim.p);

    const fbo = (w: number, h: number, depth: boolean) => {
      const f = gl.createFramebuffer()!;
      const c = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, c);
      gl.texStorage2D(gl.TEXTURE_2D, 1, hdr ? gl.RGBA16F : gl.RGBA8, w, h);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, c, 0);
      let z: WebGLTexture | null = null;
      if (depth) {
        z = gl.createTexture()!;
        gl.bindTexture(gl.TEXTURE_2D, z);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, w, h);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, z, 0);
      }
      return { f, c, z, w, h };
    };
    type FBO = ReturnType<typeof fbo>;
    let targets: { w: number; h: number; scene: FBO; mips: FBO[]; ups: FBO[] } | null = null;
    const size = (w: number, h: number) => {
      if (targets && targets.w === w && targets.h === h) return targets;
      if (targets) for (const t of [targets.scene, ...targets.mips, ...targets.ups]) { gl.deleteFramebuffer(t.f); gl.deleteTexture(t.c); if (t.z) gl.deleteTexture(t.z); }
      const half = (k: number) => [Math.max(1, w >> k), Math.max(1, h >> k)] as const;
      targets = { w, h, scene: fbo(w, h, true), mips: [2, 3, 4].map((k) => fbo(...half(k), false)), ups: [2, 3].map((k) => fbo(...half(k), false)) };
      return targets;
    };
    let layered: { w: number; h: number; ms: WebGLFramebuffer; rb: WebGLRenderbuffer[]; out: FBO } | null = null;
    const layer = (w: number, h: number) => {
      if (layered && layered.w === w && layered.h === h) return layered;
      if (layered) { gl.deleteFramebuffer(layered.ms); layered.rb.forEach((r) => gl.deleteRenderbuffer(r)); gl.deleteFramebuffer(layered.out.f); gl.deleteTexture(layered.out.c); }
      const format = hdr ? gl.RGBA16F : gl.RGBA8;
      const samples = Math.min(4, ...Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES) as Int32Array).slice(0, 1));
      const ms = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, ms);
      const rb = [[format, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].map(([f, at]) => {
        const r = gl.createRenderbuffer()!;
        gl.bindRenderbuffer(gl.RENDERBUFFER, r);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, f, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r);
        return r;
      });
      layered = { w, h, ms, rb, out: fbo(w, h, false) };
      return layered;
    };
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    return { prog, layer, hdr, P, plateTex, figTex, atlas, starTex, mask, nameVao, drift, shadow, bulbs, smoke, empty, flakes, size, ext };
  }

  // ---------------------------------------------------------------- state
  let L: Layout = { width: canvas.clientWidth || 390, height: canvas.clientHeight || 844, dpr: devicePixelRatio || 1, globe: { cx: 195, cy: 340, r: 170 }, text: { x: 20, y: 560, w: 350, h: 220 } };
  const calmly = matchMedia('(prefers-reduced-motion: reduce)');
  let posing = false;                  // for the saved picture: arm at rest
  let words = opts.words, ink = false, any = false, wrote = 0, inkAmt = 0;
  const work = document.createElement('canvas');
  type Phase = 'dark' | 'shaking' | 'sequence' | 'settled';
  let phase: Phase = opts.still ? 'settled' : 'dark';
  let t = opts.still ? 100 : 0, clock = 10, held: number | null = null;
  let E = 0, haze = 0, thin = opts.still ? .05 : 1, kick = 0, lastShake = 0;
  const omega: V3 = [0, 1.6, 0];
  let swirl = 0;
  const lit = { run: 0, boost: 0, tree: 0, win: [0, 0, 0, 0, 0, 0], letter: new Float32Array(40), here: new Float32Array(40), name: 0, fig: 0, star: 0 };
  const done = { letter: 0, window: 0, star: false, settled: false };
  const fns: Partial<Record<GlobeEvent, ((i: number) => void)[]>> = {};
  const emit = (e: GlobeEvent, i = 0) => fns[e]?.forEach((f) => f(i));
  const letterAt = (i: number) => 2.5 + i * Math.min(.13, 1.5 / Math.max(1, nLetters));
  const windowAt = (k: number) => 4.8 + k * .42;
  const STAR0 = 5.2, STAR1 = 8.5, WAVE = 9.6, END = 11;

  /** what each light should be at this moment of the sequence */
  function targets() {
    const on = phase === 'sequence' || phase === 'settled';
    return {
      letter: (i: number) => (on && t > letterAt(i) ? 1 : 0),
      here: on && t > 1.2 ? 1 : 0,
      win: (g: number) => (on && t > windowAt(ORDER.indexOf(g)) ? 1 : 0),
      tree: on && t > STAR1 ? 1 : 0,
      star: on ? clamp((t - STAR0) / (STAR1 - STAR0)) : 0,
    };
  }
  function settleLights(dt: number) {
    const g = targets();
    const to = (v: number, target: number, up: number, down: number) => v + (target - v) * (1 - Math.exp(-dt * (target > v ? up : down)));
    let name = 0;
    for (let i = 0; i < nLetters; i++) {
      lit.letter[i] = to(lit.letter[i], g.letter(i), 4, 5);
      lit.here[i] = to(lit.here[i], g.here, 9, 4);
      name += lit.letter[i];
    }
    lit.name = name / Math.max(1, nLetters);
    for (let i = 0; i < 6; i++) lit.win[i] = to(lit.win[i], g.win(i), 5, 2.8);
    lit.tree = to(lit.tree, g.tree, 12, 2.8);
    // the light runs down from the star, then the windows answer
    if (g.tree) { lit.run = clamp((t - STAR1) / 1.25); lit.boost = smooth(STAR1 + 1.0, STAR1 + 1.9, t); }
    else { lit.boost *= Math.exp(-dt * 3); if (lit.tree < .01) lit.run = 0; }
    lit.fig = to(lit.fig, phase === 'dark' ? 0 : t > 1.2 || phase === 'shaking' ? 1 : lit.fig, 5, 3);
    lit.star = g.star > 0 ? g.star : lit.star * Math.exp(-dt * 6);
  }
  function snap() {
    const g = targets();
    for (let i = 0; i < nLetters; i++) { lit.letter[i] = g.letter(i); lit.here[i] = g.here; }
    lit.name = g.letter(nLetters - 1);
    for (let i = 0; i < 6; i++) lit.win[i] = g.win(i);
    lit.tree = g.tree; lit.run = g.tree ? clamp((t - STAR1) / 1.25) : 0; lit.boost = g.tree ? smooth(STAR1 + 1.0, STAR1 + 1.9, t) : 0; lit.star = g.star; lit.fig = phase === 'dark' ? 0 : 1;
  }

  function update(dt: number) {
    clock += dt;
    const now = performance.now();
    if (phase === 'shaking' && now - lastShake > 500) release();
    if (held === null) t += dt;
    if (phase === 'shaking') E = Math.max(E * Math.exp(-dt * .35), .55);
    else E *= Math.exp(-dt * (t < .5 ? .3 : .95));
    if (E < .004) E = 0;
    const wantHaze = phase === 'shaking' ? clamp(E * .9, 0, .92) : phase === 'sequence' ? .92 * (1 - smooth(.9, 3.3, t)) * (E > .001 ? 1 : 0) : 0;
    haze += (wantHaze - haze) * (1 - Math.exp(-dt * (wantHaze > haze ? 5 : 2.4)));
    thin = phase === 'shaking' ? Math.min(1, thin + dt * 3) : phase === 'sequence' ? Math.min(thin, 1 - .94 * smooth(2.6, 6.0, t)) : thin;
    swirl += dt * omega[1] * E * .7;
    for (let i = 0; i < 3; i++) omega[i] *= Math.exp(-dt * .25);
    inkAmt += ((ink ? 1 : 0) - inkAmt) * (1 - Math.exp(-dt * 2.6));
    settleLights(dt);
    if (flight && !flightHeld) flight.step(dt, emit);
    if (phase === 'sequence' || (phase === 'settled' && held === null && !done.settled && !opts.still)) {
      while (done.letter < nLetters && t > letterAt(done.letter)) emit('letter', done.letter++);
      while (done.window < 6 && t > windowAt(done.window)) emit('window', ORDER[done.window++]);
      if (!done.star && t > STAR1) { done.star = true; emit('star'); }
      if (!done.settled && t > END) { done.settled = true; phase = 'settled'; emit('settled'); }
    }
  }

  /** the height above which the water has already cleared */
  const clearY = () => (phase === 'sequence' ? 1.15 - 1.75 * smooth(1.0, 4.8, t) : phase === 'shaking' ? 1.4 : .2);
  const front = (): [number, number] => [meta.star[1] + .12 - (meta.star[1] + .85) * lit.run, lit.tree * Math.sin(Math.PI * clamp(lit.run)) ];

  function release() {
    if (phase !== 'shaking') return;
    phase = 'sequence'; t = 0;
    done.letter = done.window = 0; done.star = done.settled = false;
  }

  // ---------------------------------------------------------------- Santa
  function greet() {
    if (called === null || !flight) return;
    if (called || phase === 'dark') flight.start(called);
    called = null;
  }
  const crew = () => { if (sack && !flight) try { flight = createFlight(gl, sack, R.prog, R.hdr); } catch (e) { console.warn(e); sack = null; } };
  const view = (W: number, H: number, k: number): View => {
    const { cx, r } = L.globe, beside = L.text.x > cx;
    return { W, H, k, proj, exposure: meta.exposure, warm: .5 * inkAmt * lit.tree, left: cx / r, right: beside ? (L.text.x - cx) / r : (L.width - cx) / r };
  };

  // ---------------------------------------------------------------- drawing
  const v3 = (p: Prog, n: string, a: number, b: number, c: number) => gl.uniform3f(p.u(n), a, b, c);
  function bind(p: Prog, n: string, unit: number, tex: WebGLTexture) {
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(p.u(n), unit);
  }
  const winPos = new Float32Array(meta.win.flat()), winCol = new Float32Array(18), letterU = new Float32Array(160);
  let proj: [number, number, number, number] = [1, 0, 1, 0];

  function use(p: Prog) { gl.useProgram(p.p); gl.uniform4f(p.u('uProj'), ...proj); }
  function lights(p: Prog) {
    v3(p, 'uMoonDir', -.753, .622, .215); v3(p, 'uMoon', .17, .24, .40); v3(p, 'uAmb', .030, .050, .100);
    gl.uniform3fv(p.u('uTreePos'), meta.star);
    const tl = lit.tree * lit.run;
    v3(p, 'uTreeCol', .34 * tl, .24 * tl, .13 * tl);
    gl.uniform3fv(p.u('uWinPos'), winPos);
    for (let i = 0; i < 6; i++) for (let k = 0; k < 3; k++) winCol[i * 3 + k] = meta.winCol[i][k] * lit.win[i] * (1 + .35 * lit.boost) * .13;
    gl.uniform3fv(p.u('uWinCol'), winCol);
    v3(p, 'uNameCol', 1.0, .60, .30);
  }

  // the part of the buffer the name and its drifts cover
  const lo = [9, 9, 9], hi = [-9, -9, -9];
  for (const [data, stride] of [[name.verts, 11], [name.drift, 7]] as const)
    for (let i = 0; i < data.length; i += stride) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], data[i + a]); hi[a] = Math.max(hi[a], data[i + a]); }
  function nameRect(W: number, H: number) {
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let i = 0; i < 8; i++) {
      const x = i & 1 ? hi[0] : lo[0], qy = (i & 2 ? hi[1] : lo[1]) - EYE_Y, qz = (i & 4 ? hi[2] : lo[2]) - 7.2;
      const d = qy * FY + qz * FZ, yv = qy * UPY + qz * UPZ;
      const px = ((proj[0] * x + proj[1] * d) / d * .5 + .5) * W, py = ((proj[2] * yv + proj[3] * d) / d * .5 + .5) * H;
      x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
    }
    const x = Math.max(0, Math.floor(x0) - 3), y = Math.max(0, Math.floor(y0) - 3);
    return { x, y, w: Math.max(1, Math.min(W, Math.ceil(x1) + 3) - x), h: Math.max(1, Math.min(H, Math.ceil(y1) + 3) - y) };
  }

  function render(W: number, H: number, k: number) {          // k: buffer px per css px
    const { P } = R, tg = R.size(W, H);
    const { cx, cy, r } = L.globe;
    const cssW = W / k, cssH = H / k;
    const A = 2 * r / (CT.r * cssW), C = 2 * r / (CT.r * cssH);
    proj = [A, 2 * cx / cssW - 1 - A * CT.x, C, 1 - 2 * cy / cssH - C * CT.y];
    const screen = (p: Prog) => {
      gl.uniform2f(p.u('uRes'), W, H); gl.uniform4f(p.u('uGlobe'), cx, cy, r, k); v3(p, 'uCentre', CT.x, CT.y, CT.r);
    };
    const flick = (i: number) => 1 + .035 * Math.sin(clock * (7 + i) + i * 2.1) * Math.sin(clock * (3.3 + i * .7));
    const moonUp = 1;

    gl.bindFramebuffer(gl.FRAMEBUFFER, tg.scene.f);
    gl.viewport(0, 0, W, H);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.ALWAYS); gl.depthMask(true);
    gl.bindVertexArray(R.empty);

    // plates
    const c = P.comp;
    gl.useProgram(c.p); screen(c);
    const names = ['uCM', 'uWM', 'uCT', 'uWT', 'uCA', 'uCB', 'uWW', 'uCN', 'uWN', 'uD'];
    names.forEach((n, i) => bind(c, n, i, R.plateTex[i]));
    const sc = meta.scale, tr = lit.tree * (1 + .025 * Math.sin(clock * 2.3) * Math.sin(clock * 5.1));
    const scl = (n: string, v: number) => v3(c, n, v, v, v);
    scl('uSM', sc.core_moon * moonUp); scl('uSMw', sc.wide_moon * moonUp);
    scl('uST', sc.core_tree * tr); scl('uSTw', sc.wide_tree * tr);
    scl('uSN', sc.core_name * lit.name * 1.4); scl('uSNw', sc.wide_name * lit.name * 1.4);
    gl.uniform2f(c.u('uFront'), ...front());
    const sw = new Float32Array(18);
    let allWin = 0;
    for (let i = 0; i < 6; i++) {
      const s = (i < 3 ? sc.core_win_a : sc.core_win_b) * lit.win[i] * flick(i) * (1 + .32 * lit.boost);
      for (let q = 0; q < 3; q++) sw[i * 3 + q] = meta.winCol[i][q] * s;
      allWin += lit.win[i] / 6;
    }
    gl.uniform3fv(c.u('uSW'), sw);
    scl('uSWw', sc.wide_win * allWin);
    gl.uniform2f(c.u('uH'), .225, .62);
    v3(c, 'uDepth', meta.near, meta.far, meta.euclid);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthFunc(gl.LEQUAL);

    gl.enable(gl.BLEND);
    const over = () => gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    const add = () => gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    over();

    // the figure, behind his drift
    if (lit.fig > .01) {
      use(P.fig); lights(P.fig);
      // the picture is cut at the knees; the drift hides him from the waist (74% down) on
      const fm = meta.figure, h = fm.height / .72, w = h * figAspect, top = fm.driftTop + fm.height;
      const key = .12 + .5 * Math.max(lit.tree, lit.name * .7);
      v3(P.fig, 'uKey', key * 1.0, key * .72, key * .48);
      gl.uniform1f(P.fig.u('uShow'), lit.fig);
      // once after the star, then for a couple of seconds every nine, so the resting scene stays alive
      const since = t - WAVE, again = since > 5 && !opts.still && !calmly.matches;
      const pose = phase === 'dark' || phase === 'shaking' || posing ? REST : wave(again ? since % 9 : since);
      gl.depthMask(true);
      for (const i of [1, 0]) {                        // the arm, then the body: the shoulder turns behind the strap
        bind(P.fig, 'uTex', 0, R.figTex[i]);
        v3(P.fig, 'uAt', fm.pos[0], top - h / 2, fm.pos[2] - i * .002);
        gl.uniform4f(P.fig.u('uQuad'), w, h, pivot[0], pivot[1]);
        v3(P.fig, 'uBend', ...pose);
        const [gx, gy] = i ? S.ARM_GRID : [1, 1];
        gl.uniform2i(P.fig.u('uGrid'), gx, gy);
        gl.drawArrays(gl.TRIANGLES, 0, gx * gy * 6);
      }
    }

    if (flight && !posing) { flight.behind(view(W, H, k)); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); over(); gl.bindVertexArray(R.empty); }

    // the name: drawn on its own with multisampling, then laid over the scene
    const here = lit.here[0];
    if (here > .002) {
      const box = nameRect(W, H), layer = R.layer(box.w, box.h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, layer.ms);
      gl.viewport(-box.x, -box.y, W, H);
      gl.depthMask(true);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const mounds = (v: { v: WebGLVertexArrayObject; n: number }) => {
        use(P.drift); lights(P.drift);
        gl.uniform1f(P.drift.u('uShow'), here); gl.uniform1f(P.drift.u('uNameGlow'), lit.name);
        gl.depthMask(false);
        gl.bindVertexArray(v.v); gl.drawArrays(gl.TRIANGLES, 0, v.n);
        gl.depthMask(true);
      };
      const letters = () => {
        use(P.name); lights(P.name);
        for (let i = 0; i < 40; i++) { letterU[i * 4] = lit.here[i]; letterU[i * 4 + 1] = lit.letter[i] * flick(i % 6); }
        gl.uniform4fv(P.name.u('uLetter'), letterU);
        bind(P.name, 'uAtlas', 0, R.atlas);
        gl.uniform1f(P.name.u('uSpread'), NAME_SPREAD);
        gl.bindVertexArray(R.nameVao.v); gl.drawArrays(gl.TRIANGLES, 0, R.nameVao.n);
      };
      mounds(R.drift); mounds(R.shadow); letters();
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, layer.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, layer.out.f);
      gl.blitFramebuffer(0, 0, box.w, box.h, 0, 0, box.w, box.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, tg.scene.f);
      gl.viewport(box.x, box.y, box.w, box.h);
      gl.disable(gl.DEPTH_TEST);
      gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      gl.useProgram(P.blit.p); gl.bindVertexArray(R.empty);
      bind(P.blit, 'uTex', 0, layer.out.c); gl.drawArrays(gl.TRIANGLES, 0, 3);
      // the letters' depth, so that flakes pass behind and before them
      gl.viewport(0, 0, W, H);
      gl.enable(gl.DEPTH_TEST); gl.colorMask(false, false, false, false);
      letters();
      gl.colorMask(true, true, true, true);
      over();
    }
    gl.depthMask(false);

    // chimney smoke and tree bulbs
    use(P.pts);
    gl.uniform2f(P.pts.u('uFront'), ...front());
    gl.uniform1f(P.pts.u('uT'), clock); gl.uniform1f(P.pts.u('uPx'), C * H * .5);
    gl.uniform1f(P.pts.u('uMode'), 1); gl.uniform1f(P.pts.u('uAlpha'), 1 - haze);
    const sm = .035 + .05 * allWin;
    v3(P.pts, 'uTint', sm * 1.5 + allWin * .03, sm * 1.9, sm * 2.9);
    gl.bindVertexArray(R.smoke.v); gl.drawArrays(gl.POINTS, 0, R.smoke.n);
    if (lit.tree > .01) {
      add();
      gl.uniform1f(P.pts.u('uMode'), 0); gl.uniform1f(P.pts.u('uAlpha'), lit.tree * .9 * (1 - haze * .7));
      gl.bindVertexArray(R.bulbs.v); gl.drawArrays(gl.POINTS, 0, R.bulbs.n);
    }

    // the blizzard
    over();
    use(P.snow); lights(P.snow);
    gl.uniform1f(P.snow.u('uPx'), C * H * .5); gl.uniform1f(P.snow.u('uThin'), thin);
    gl.uniform1f(P.snow.u('uAmbient'), AMBIENT); gl.uniform2f(P.snow.u('uView'), W, H);
    gl.uniform1f(P.snow.u('uDim'), 1); gl.uniform1f(P.snow.u('uClearY'), clearY());
    R.flakes.draw(Math.round(FLAKES * (quality < .7 ? .6 : 1)));

    // this person's crystal: a few near the glass, then the one that becomes the star
    gl.bindVertexArray(R.empty);
    const crystal = (at: V3, s: number, turn: number, tilt: number, col: V3, alpha: number, blur: number, glow: number) => {
      gl.uniform3f(P.flake.u('uAt'), ...at); v3(P.flake, 'uShape', s, turn, tilt); gl.uniform3f(P.flake.u('uColor'), ...col);
      gl.uniform1f(P.flake.u('uAlpha'), alpha); gl.uniform1f(P.flake.u('uBlur'), blur); gl.uniform1f(P.flake.u('uGlow'), glow);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    const near = phase === 'shaking' ? clamp(E * 1.4) : phase === 'sequence' ? clamp(E * 2) * (1 - smooth(3, 5.5, t)) : 0;
    const cool: V3 = [.36 + .1 * allWin, .46, .66];
    use(P.flake); bind(P.flake, 'uTex', 0, R.starTex);
    gl.disable(gl.DEPTH_TEST);
    if (near > .01) {
      for (let i = 0; i < 6; i++) {
        const a = swirl * (.8 + .12 * i) + i * 1.9, rad = .48 + .05 * (i % 3), sink = phase === 'sequence' ? t * (.09 + .02 * i) : 0;
        const at: V3 = [Math.sin(a) * rad, ((i * .37 + .1) % 1) * 1.1 - .45 - sink + .05 * Math.sin(clock + i), .3 + .35 * Math.cos(a)];
        if (Math.hypot(...at) < .95) crystal(at, .085 + .03 * ((i * .61) % 1), a * .7 + i, .5 * Math.sin(clock * .9 + i), cool, near * .72, 2.6 + (i % 3) * .7, .1);
      }
    }
    const k1 = lit.star;
    if (k1 > .001) {
      // quick to set off, then ever slower: the last half second hardly moves
      const e = k1 < .3 ? k1 * k1 / .3 * 1.62 : 1 - .514 * ((1 - k1) / .7) ** 2.4, tip = meta.star;
      const from: V3 = [.26, .80, .42], f = 1 - e;
      const at: V3 = [from[0] * f + tip[0] * e + .11 * Math.sin(k1 * 9) * f, from[1] * f + (tip[1] + .045) * e + .09 * f * e, from[2] * f + tip[2] * e];
      const landed = lit.tree;
      const tw = 1 + .08 * Math.sin(clock * 2.1) * Math.sin(clock * 3.7);
      const warm: V3 = [.66 + .45 * landed, .80 + .17 * landed, 1.05 - .5 * landed];
      const alpha = Math.min(1, k1 * 5) * (phase === 'dark' || phase === 'shaking' ? k1 : 1);
      if (landed < .95) gl.enable(gl.DEPTH_TEST);
      crystal(at, .115 - .025 * e, f * 3.2 * Math.sin(k1 * 4), f * .9 * Math.sin(k1 * 7), warm, alpha, 0, .15 + landed * .75 * tw);
      gl.disable(gl.DEPTH_TEST);
      use(P.glow); add();
      gl.uniform3f(P.glow.u('uAt'), ...at); v3(P.glow, 'uShape', .16 + .12 * landed, 0, 0);
      v3(P.glow, 'uColor', .24 + .66 * landed, .32 + .40 * landed, .50 - .06 * landed);
      gl.uniform1f(P.glow.u('uAlpha'), alpha * (.6 + .4 * landed) * tw * (1 - haze)); gl.uniform1f(P.glow.u('uRays'), landed);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.bindVertexArray(R.empty);

    // bloom round real lights
    gl.disable(gl.BLEND);
    let src = tg.scene;
    const pass = (p: Prog, from: { c: WebGLTexture; w: number; h: number }, to: typeof src) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.viewport(0, 0, to.w, to.h);
      bind(p, 'uTex', 0, from.c); gl.uniform2f(p.u('uTexel'), 1 / from.w, 1 / from.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    gl.useProgram(P.down.p);
    tg.mips.forEach((m, i) => { gl.uniform1f(P.down.u('uCut'), i ? 0 : .8); pass(P.down, src, m); src = m; });
    gl.useProgram(P.up.p);
    // wide into mid, mid into fine
    for (let i = 1; i >= 0; i--) {
      const to = tg.ups[i];
      gl.uniform1f(P.up.u('uW'), 1); pass(P.up, i === 1 ? tg.mips[2] : tg.ups[1], to);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      gl.uniform1f(P.up.u('uW'), .8); pass(P.up, tg.mips[i], to);
      gl.disable(gl.BLEND);
    }

    // glass, haze, grade, words
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    const f = P.final;
    use(f); screen(f);
    bind(f, 'uScene', 0, tg.scene.c); bind(f, 'uBloom', 2, tg.ups[0].c); bind(f, 'uMask', 3, R.mask);
    gl.uniform4f(f.u('uText'), L.text.x, L.text.y, L.text.w, L.text.h);
    gl.uniform1f(f.u('uT'), clock % 100); gl.uniform1f(f.u('uHaze'), haze); gl.uniform1f(f.u('uInk'), inkAmt); gl.uniform1f(f.u('uWrite'), posing ? 999 : wrote);
    gl.uniform1f(f.u('uClearY'), clearY()); gl.uniform1f(f.u('uWarm'), .40 + .20 * lit.tree + .14 * allWin);
    gl.uniform1f(f.u('uExposure'), meta.exposure); gl.uniform1f(f.u('uSwirl'), swirl);
    v3(f, 'uHazeCol', .17 + .09 * allWin, .23 + .05 * allWin, .36);
    gl.uniform3fv(f.u('uRefl'), [1.0 * lit.tree, .62 * lit.tree, .25 * lit.tree, .9 * allWin, .5 * allWin, .18 * allWin, .8 * lit.name, .45 * lit.name, .2 * lit.name]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (flight) { flight.before(view(W, H, k), posing); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(R.empty); }

    // quiet snow in the night outside
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    const o = P.out;
    gl.useProgram(o.p);
    gl.uniform2f(o.u('uView'), W, H); gl.uniform1f(o.u('uT'), clock); gl.uniform1f(o.u('uPx'), k);
    v3(o, 'uBall', cx * k, H - cy * k, r * k);
    gl.drawArrays(gl.POINTS, 0, Math.round(clamp(cssW * cssH / 2400, 90, 320)));
  }

  function simulate(dt: number) {
    const { P, flakes } = R, s = P.sim;
    gl.useProgram(s.p);
    gl.uniform1f(s.u('uDt'), dt); gl.uniform1f(s.u('uT'), clock % 1000); gl.uniform1f(s.u('uE'), E);
    gl.uniform1f(s.u('uKick'), kick); gl.uniform1f(s.u('uAmbient'), AMBIENT); gl.uniform1f(s.u('uGround'), GROUND);
    gl.uniform3f(s.u('uOmega'), ...omega);
    flakes.step();
    kick = 0;
  }

  function uploadWords() {
    const made = wordMask(words, work), { img } = made;
    any = made.any; ink = any && wrote > 0;
    gl.bindTexture(gl.TEXTURE_2D, R.mask);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
  }

  // ---------------------------------------------------------------- loop, resolution, visibility
  R = initGL();
  uploadWords();
  if (opts.still) { snap(); inkAmt = ink ? 1 : 0; }
  let quality = 1, raf = 0, last = 0, ema = 16.7, cpu = 0, gpu = 0, odd = false, slow = 0, fast = 0, dead = false, lost = false, sized = '';
  const queries: WebGLQuery[] = [];

  function bufferSize() {
    let k = Math.min(L.dpr, 2) * quality;
    const max = 2.4e6 * quality;
    if (L.width * L.height * k * k > max) k = Math.sqrt(max / (L.width * L.height));
    return { W: Math.max(2, Math.round(L.width * k)), H: Math.max(2, Math.round(L.height * k)), k };
  }
  function draw() {
    const { W, H } = bufferSize();
    if (sized !== `${W}x${H}`) { canvas.width = W; canvas.height = H; sized = `${W}x${H}`; }
    render(W, H, W / L.width);
  }
  function timed(f: () => void) {
    const ext = R.ext;
    if (ext && queries.length && gl.getQueryParameter(queries[0], gl.QUERY_RESULT_AVAILABLE)) {
      const q = queries.shift()!;
      if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) gpu = gpu ? gpu * .9 + gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e7 : gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
      gl.deleteQuery(q);
    }
    const q = ext && queries.length < 3 ? gl.createQuery() : null;
    if (q) gl.beginQuery(ext!.TIME_ELAPSED_EXT, q);
    f();
    if (q) { gl.endQuery(ext!.TIME_ELAPSED_EXT); queries.push(q); }
  }
  let carry = 0;
  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    const gap = last ? now - last : 16.7;
    last = now;
    ema = ema * .93 + Math.min(gap, 100) * .07;
    // resolution follows what the device can hold
    if (ema > 22) { slow += gap; fast = 0; } else if (ema < 18) { fast += gap; slow = 0; } else slow = fast = 0;
    if (slow > 1200 && quality > .55) { quality = Math.max(.55, quality * .85); slow = 0; }
    if (fast > 6000 && quality < 1) { quality = Math.min(1, quality * 1.1); fast = 0; }
    carry += Math.min(gap, 66) / 1000;
    const calm = (phase === 'dark' || phase === 'settled') && E === 0 && !flight?.flying;
    odd = !odd;
    if (calm && odd) return;                         // thirty frames a second are plenty for quiet snow
    const dt = Math.min(carry, .1); carry = 0;       // slow devices drop frames, not time
    const t0 = performance.now();
    timed(() => { update(dt); simulate(Math.min(dt, .05)); draw(); });
    cpu = cpu * .9 + (performance.now() - t0) * .1;
  }
  const run = () => { if (!raf && !dead && !lost && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  const onVisibility = () => (document.hidden ? stop() : run());
  const onLost = (e: Event) => { e.preventDefault(); lost = true; stop(); };
  const onRestored = () => { lost = false; queries.length = 0; sized = ''; R = initGL(); uploadWords(); if (flight) { const at = flight.time; flight = null; crew(); (flight as Flight | null)?.seek(at); } run(); };
  document.addEventListener('visibilitychange', onVisibility);
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);
  draw();
  run();
  const packed = fetch(base + '../sleigh.bin', { signal: late.signal }).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => {
    if (dead || !b) return;
    sack = b; if (!lost) { crew(); greet(); }
  }).catch(() => {});

  return {
    shake(dx, dy) {
      lastShake = performance.now();
      const mag = Math.hypot(dx, dy) / Math.max(60, L.globe.r);
      if (phase !== 'shaking') {
        phase = 'shaking'; held = null; t = 0; E = Math.max(E, .5); kick = .85;
        emit('storm');
      }
      E = Math.min(1.35, E + mag * .45);
      kick = Math.min(1, kick + mag * .5);
      // a sideways swipe turns the water round the upright axis, an up-down one tumbles it
      omega[1] = clamp(omega[1] + dx / L.globe.r * 2.4, -3.2, 3.2);
      omega[2] = clamp(omega[2] - dx / L.globe.r * .7, -1.2, 1.2);
      omega[0] = clamp(omega[0] + dy / L.globe.r * 1.8, -2.2, 2.2);
      if (Math.abs(omega[1]) < .7) omega[1] = omega[1] < 0 ? -.7 : .7;
    },
    release,
    visit(there = false) { called = there; greet(); },
    land(x, y) {
      if (!flight || lost) return false;
      // the point on the snow seen there; never up among the trees, never under the globe's foot
      const { cx, cy, r } = L.globe, k = CT.r / r, beside = x > cx + r;
      const ray = (sy: number) => { const ty = CT.y - (sy - cy) * k; return { dy: FY + UPY * ty, dz: FZ + UPZ * ty }; };
      const q = ray(Math.max(y, cy + r * (beside ? 1.18 : 1.75))), d = (SNOW - EYE_Y) / q.dy;
      const strip: Strip = { x: (x - cx) * k * d, z: 7.2 + q.dz * d, half: Math.min(1.3, (beside ? (L.width - x) : L.width / 2) * k * d), beside };
      flight.land(strip); return true;
    },
    fly(s, landing) { flightHeld = true; return landing ? flight?.seekLanding(s) : flight?.seek(s); },
    layout(l) { L = l; if (!lost) { update(0); draw(); } },
    write(n) { wrote = Math.min(999, n); ink = any && wrote > 0; },
    packed,
    setWords(c) { words = c; if (!lost) uploadWords(); },
    on(e, f) { (fns[e] ||= []).push(f); },
    snapshot(w, h, layout, lettering) {
      const out = document.createElement('canvas');
      out.width = w; out.height = h;
      if (lost || gl.isContextLost()) throw new Error('The drawing context is lost');
      const keep = { L, phase, t, E, haze, thin, inkAmt, lit: { ...lit, win: lit.win.slice(), letter: lit.letter.slice(), here: lit.here.slice() } };
      const own = words; words = lettering; uploadWords();
      L = layout; phase = 'settled'; t = 100; E = 0; haze = 0; thin = 0; snap(); inkAmt = any ? 1 : 0;
      canvas.width = w; canvas.height = h;
      posing = true; render(w, h, w / layout.width); posing = false;
      out.getContext('2d')!.drawImage(canvas, 0, 0);
      ({ L, phase, t, E, haze, thin, inkAmt } = keep);
      Object.assign(lit, keep.lit);
      words = own; uploadWords();                    // before the next live frame, or it would show the picture's words
      sized = ''; draw();
      return out;
    },
    destroy() {
      dead = true; stop(); late.abort();
      for (const b of [...plates, body, arm]) b?.close();
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
    stats: () => ({ frameMs: ema, cpuMs: cpu, gpuMs: gpu, scale: quality, width: canvas.width, height: canvas.height, hdr: R.hdr, t, phase }),
    seek(s) {
      held = s;
      if (s === null) return;
      phase = s >= END ? 'settled' : 'sequence'; t = s; E = s < 1 ? 1.1 : 1.1 * Math.exp(-s * .9); snap();
      haze = .92 * (1 - smooth(.9, 3.3, s)); thin = 1 - .94 * smooth(2.6, 6.0, s);
      done.letter = done.window = 0; done.star = done.settled = false;
    },
  };
}
