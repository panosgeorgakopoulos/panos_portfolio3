// The globe's sounds, all computed here (no samples): the name's own melody on glass tines with a touch of
// small bells as each letter appears, snow swirling while the globe is shaken, a chime when the star lights, and
// the night itself: a church bell, rockets, shells bursting far away.
// Every pitch sits on one major pentatonic, so any overlap of any name stays consonant.
const PENTA = [0, 2, 4, 7, 9];
const GREEK = 'αβγδεζηθικλμνξοπρστυφχψω', LATIN = 'abcdefghijklmnopqrstuvwxyz';
export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** The name as a phrase: the letter picks the scale degree, the line moves by small steps. */
export function phrase(letters: string[]) {
  const bare = letters.map((c) => c.normalize('NFD')[0].toLowerCase().replace('ς', 'σ'));
  let h = 2166136261;
  for (const c of bare.join('')) h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  const tonic = [67, 69, 70, 72, 74][(h >>> 0) % 5];
  const midiAt = (s: number) => tonic + 12 * Math.floor(s / 5) + PENTA[((s % 5) + 5) % 5];
  let prev = 2;
  const notes = bare.map((c) => {
    let k = GREEK.indexOf(c); if (k < 0) k = LATIN.indexOf(c); if (k < 0) k = c.codePointAt(0)!;
    let best = prev, d = Infinity;
    for (let s = (k % 5) - 5; s <= 9; s += 5) if (s >= -1 && Math.abs(s - prev - (k % 3 - 1)) < d) { d = Math.abs(s - prev - (k % 3 - 1)); best = s; }
    prev = best;
    return midiAt(best);
  });
  return { notes, chord: [tonic - 12, tonic - 5, tonic + 4, tonic + 12] };
}

export function tine(rate: number, midi: number): Float32Array {
  const f = hz(midi), ring = Math.min(2.4, 1.6 * Math.sqrt(660 / f));
  const out = new Float32Array(Math.ceil(rate * Math.min(3, ring * 2.4)));
  // [frequency ratio, level, decay seconds]; 6.267 is the first upper bending mode of a clamped bar
  for (const [ratio, level, decay] of [[1, 1, ring], [1.0017, .32, ring * .8], [2, .07, ring * .35], [6.267, .14, .11], [17.55, .04, .025]]) {
    const w = (2 * Math.PI * f * ratio) / rate;
    if (w > 2.7) continue;
    const r = Math.exp(-1 / (decay * rate / 2.2)), c = 2 * r * Math.cos(w);
    let y1 = level * r * Math.sin(w), y2 = 0;
    out[1] += y1;
    for (let i = 2; i < out.length; i++) { const y = c * y1 - r * r * y2; out[i] += y; y2 = y1; y1 = y; }
  }
  let peak = 0;
  const attack = Math.floor(rate * .003), fade = Math.floor(rate * .05);
  for (let i = 0; i < out.length; i++) {
    if (i < attack) out[i] *= i / attack;
    if (i > out.length - fade) out[i] *= (out.length - 1 - i) / fade;
    peak = Math.max(peak, Math.abs(out[i]));
  }
  for (let i = 0; i < out.length; i++) out[i] /= peak;
  return out;
}

/** One shake of a sleigh bell: a handful of small jingles, each a tight cluster of inharmonic partials. */
export function jingle(rate: number): Float32Array {
  const out = new Float32Array(Math.ceil(rate * .42));
  let seed = 9;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
  for (let hit = 0; hit < 7; hit++) {
    const at = Math.floor(rate * (hit * .014 + rnd() * .012)), level = (1 - hit / 9) * (.5 + rnd() * .5);
    for (const f of [2637, 3520, 4699, 5920, 7459]) {
      const w = (2 * Math.PI * f * (1 + (rnd() - .5) * .05)) / rate;
      if (w > 2.7) continue;
      const r = Math.exp(-1 / (rate * (.035 + rnd() * .05)));
      for (let i = 0, y = level * (.3 + rnd() * .7), ph = 0; at + i < out.length; i++, ph += w, y *= r) out[at + i] += y * Math.sin(ph);
    }
  }
  return normal(out, rate);
}

const dice = (seed: number) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;

/** A shell bursting far away: a thump in the chest, then air rolling off through the valley. */
export function boom(rate: number, seed: number): Float32Array {
  const out = new Float32Array(Math.ceil(rate * 2.2)), rnd = dice(seed); let a = 0, b = 0, ph = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate, cut = .30 * Math.exp(-t * 6) + .022;
    a += cut * (rnd() * 2 - 1 - a); b += cut * (a - b);
    ph += (2 * Math.PI * (46 + 62 * Math.exp(-t * 19))) / rate;
    out[i] = Math.sin(ph) * Math.exp(-t * 6.5) * .9 + b * 5.5 * (Math.exp(-t * 5) + .22 * Math.exp(-t * 1.7));
  }
  return normal(out, rate);
}
/** A rocket: a hiss that climbs and thins out. */
export function rocket(rate: number): Float32Array {
  const out = new Float32Array(Math.ceil(rate * .95)), rnd = dice(3); let low = 0, band = 0, ph = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate, f = 700 + 1500 * t, w = 2 * Math.sin((Math.PI * f) / rate), high = rnd() * 2 - 1 - low - .35 * band;
    band += w * high; low += w * band; ph += (2 * Math.PI * (820 + 900 * t)) / rate;
    out[i] = (band * .8 + Math.sin(ph) * .10) * Math.min(1, t * 14) * Math.exp(-t * 3.1);
  }
  return normal(out, rate);
}
/** The little salvo at the end of every spark. */
export function crackle(rate: number): Float32Array {
  const out = new Float32Array(Math.ceil(rate * 1.5)), rnd = dice(8);
  for (let k = 0; k < 130; k++) {
    const at = Math.floor(rate * (rnd() ** .8) * 1.3), level = .25 + .75 * rnd(), f = 1800 + 3800 * rnd(), n = Math.floor(rate * .012);
    for (let i = 0; i < n && at + i < out.length; i++) out[at + i] += level * (rnd() * 2 - 1) * Math.exp(-i / (rate * .0022)) * (.5 + .5 * Math.sin((6.283 * f * i) / rate));
  }
  return normal(out, rate);
}
/** The church bell: hum, prime, tierce, quint and nominal of a real one. */
export function toll(rate: number, midi: number): Float32Array {
  const f = hz(midi), out = new Float32Array(Math.ceil(rate * 4.5));
  for (const [ratio, level, decay] of [[.5, .55, 3.2], [1, .8, 2.0], [1.183, .55, 1.5], [1.506, .32, 1.1], [2, .85, 1.3], [2.514, .28, .7], [2.662, .22, .6], [3.011, .26, .5], [4.166, .20, .3], [5.433, .12, .2]]) {
    const w = (2 * Math.PI * f * ratio) / rate, r = Math.exp(-1 / (decay * rate / 2.2)); if (w > 2.7) continue;
    for (let i = 0, y = level; i < out.length && y > 1e-4; i++, y *= r) out[i] += y * Math.sin(w * i) * (1 + .12 * Math.sin((6.283 * 1.7 * i) / rate));
  }
  return normal(out, rate);
}

function normal(out: Float32Array, rate: number) {
  let peak = 0;
  const attack = Math.floor(rate * .002), fade = Math.floor(rate * .04);
  for (let i = 0; i < out.length; i++) {
    if (i < attack) out[i] *= i / attack;
    if (i > out.length - fade) out[i] *= (out.length - 1 - i) / fade;
    peak = Math.max(peak, Math.abs(out[i]));
  }
  for (let i = 0; i < out.length; i++) out[i] /= peak || 1;
  return out;
}

export function instrument(ctx: BaseAudioContext) {
  const master = ctx.createGain(), bus = ctx.createGain(), wet = ctx.createGain(), room = ctx.createConvolver();
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -10; limit.knee.value = 8; limit.ratio.value = 12; limit.attack.value = .002; limit.release.value = .25;
  const rate = ctx.sampleRate, ir = ctx.createBuffer(2, Math.floor(rate * 1.6), rate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    let seed = 17 + ch, low = 0;
    for (let i = Math.floor(rate * .012); i < d.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      low += .35 * (seed / 2147483648 - low);
      d[i] = low * Math.exp(-i / (rate * .32));
    }
  }
  room.buffer = ir; wet.gain.value = .22;
  bus.connect(limit); bus.connect(room); room.connect(wet); wet.connect(limit); limit.connect(master); master.connect(ctx.destination);

  const buffers = new Map<string, AudioBuffer>();
  const make = (key: string, data: () => Float32Array) => {
    let b = buffers.get(key);
    if (!b) { const d = data(); b = ctx.createBuffer(1, d.length, rate); b.getChannelData(0).set(d); buffers.set(key, b); }
    return b;
  };
  const play = (b: AudioBuffer, level: number, when: number) => {
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = b; g.gain.value = level; s.connect(g); g.connect(bus); s.start(when);
  };

  // snow against glass: soft filtered noise whose level and brightness follow the hand
  let swirl: { gain: GainNode; band: BiquadFilterNode; src: AudioBufferSourceNode } | null = null;
  function makeSwirl() {
    const noise = ctx.createBuffer(1, rate * 2, rate), d = noise.getChannelData(0);
    let seed = 5, slow = 0;
    for (let i = 0; i < d.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      slow += .0006 * (seed / 2147483648 - slow);
      d[i] = (seed / 2147483648) * (.75 + slow * 10);
    }
    const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), gain = ctx.createGain();
    src.buffer = noise; src.loop = true; band.type = 'bandpass'; band.frequency.value = 900; band.Q.value = .7; gain.gain.value = 0;
    src.connect(band); band.connect(gain); gain.connect(bus); src.start();
    return { gain, band, src };
  }

  return {
    prepare(midi: number) { make(`t${midi}`, () => tine(rate, midi)); },
    strike(midi: number, vel: number, when = ctx.currentTime) { play(make(`t${midi}`, () => tine(rate, midi)), .2 * vel, when); },
    bell(vel: number, when = ctx.currentTime) { play(make('bell', () => jingle(rate)), .07 * vel, when); },
    warmFire(tonic: number) { return [() => make('boom0', () => boom(rate, 5)), () => make('boom1', () => boom(rate, 12)), () => make('rocket', () => rocket(rate)), () => make('crackle', () => crackle(rate)), () => make('toll', () => toll(rate, tonic - 24))]; },
    fire(kind: 'boom0' | 'boom1' | 'rocket' | 'crackle' | 'toll', level: number, when = ctx.currentTime) { const b = buffers.get(kind); if (b) play(b, level, when); },
    /** amount 0..1; it falls away by itself when the hand stops */
    swirl(amount: number, when = ctx.currentTime) {
      swirl ??= makeSwirl();
      const a = Math.min(1, Math.max(0, amount)), g = swirl.gain.gain;
      g.cancelScheduledValues(when);
      g.setTargetAtTime(.16 * a, when, .05);
      g.setTargetAtTime(0, when + .16, .45);
      swirl.band.frequency.setTargetAtTime(600 + 1500 * a, when, .12);
    },
    mute(off: boolean) { master.gain.setTargetAtTime(off ? 0 : 1, ctx.currentTime, .02); },
  };
}

/** Built only inside a user gesture; nothing sounds, and nothing is allocated, before one. */
export function createSound(letters: string[]) {
  const tune = phrase(letters);
  let ctx: AudioContext | null = null, inst: ReturnType<typeof instrument> | null = null, muted = false, dead = false;
  let timer = 0;
  const todo = [...new Set([...tune.notes, ...tune.chord])];
  let fires: (() => unknown)[] = [], shots = 0;
  function warm() {
    if (dead) return;
    if (fires.length) { fires.pop()!(); timer = window.setTimeout(warm, 30); return; } // the fireworks first: they come first
    const m = todo.shift();
    if (m !== undefined) { inst?.prepare(m); timer = window.setTimeout(warm, 30); }
  }
  const ready = () => (!muted && ctx?.state === 'running' ? inst : null);
  return {
    /** Call inside every user gesture: touch only counts on release. */
    unlock() {
      if (dead) return;
      if (!ctx) { try { ctx = new AudioContext(); inst = instrument(ctx); inst.mute(muted); fires = inst.warmFire(tune.chord[0]); warm(); } catch { ctx = null; dead = true; return; } }
      if (ctx.state !== 'running') void ctx.resume().catch(() => {});
    },
    set muted(m: boolean) { muted = m; inst?.mute(m); },
    get muted() { return muted; },
    letter(i: number) { const s = ready(); if (!s || !tune.notes.length) return; s.strike(tune.notes[i % tune.notes.length], .55); s.bell(.3); },
    window(i: number) { ready()?.strike(tune.chord[i % 3] + 12, .22); },
    star() {
      const s = ready(); if (!s) return;
      const t = ctx!.currentTime;
      tune.chord.forEach((m, i) => s.strike(m + (i < 2 ? 12 : 0), .42, t + i * .08));
      s.strike(tune.chord[2] + 12, .3, t + .34);
      s.bell(.6, t + .05); s.bell(.38, t + .36);
    },
    /** the last five seconds, down the name's own scale */
    count(i: number) { const s = ready(); if (!s) return; s.strike(tune.chord[i === 4 ? 0 : 1] + 12, .5 + i * .06); s.bell(.25); },
    midnight() {
      const s = ready(); if (!s) return; const t = ctx!.currentTime;
      s.fire('boom0', .5, t); for (let i = 0; i < 4; i++) s.fire('toll', .30 - i * .045, t + .02 + i * 2.35);
      tune.chord.forEach((m, i) => s.strike(m + 12, .32, t + .05 + i * .06));
    },
    rocket(size: number) { ready()?.fire('rocket', .05 * size); },
    /** light is faster than sound */
    boom(size: number) { const s = ready(); if (s) s.fire(shots++ % 2 ? 'boom0' : 'boom1', .36 * size, ctx!.currentTime + .10); },
    crackle(size: number) { ready()?.fire('crackle', .11 * size); },
    /** a letter written: high, soft, along the name's own tune */
    pen(i: number) { if (tune.notes.length) ready()?.strike(tune.notes[i % tune.notes.length] + 12, .09); },
    swirl(amount: number) { ready()?.swirl(amount); },
    destroy() { dead = true; clearTimeout(timer); void ctx?.close().catch(() => {}); },
  };
}
