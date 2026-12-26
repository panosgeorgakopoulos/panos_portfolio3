// The globe's sounds, all computed here (no samples): the name's own melody on glass tines with a touch of
// sleigh bell as each letter appears, snow swirling while the globe is shaken, a chime when the star lights.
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
  function warm() {
    const m = todo.shift();
    if (m !== undefined && !dead) { inst?.prepare(m); timer = window.setTimeout(warm, 30); }
  }
  const ready = () => (!muted && ctx?.state === 'running' ? inst : null);
  return {
    /** Call inside every user gesture: touch only counts on release. */
    unlock() {
      if (dead) return;
      if (!ctx) { try { ctx = new AudioContext(); inst = instrument(ctx); inst.mute(muted); warm(); } catch { ctx = null; dead = true; return; } }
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
    hoof(near: number) { ready()?.bell(.55 * near); },
    /** a letter written: high, soft, along the name's own tune */
    pen(i: number) { if (tune.notes.length) ready()?.strike(tune.notes[i % tune.notes.length] + 12, .09); },
    clink() { const s = ready(); s?.strike(tune.chord[3] + 24, .4); s?.strike(tune.chord[2] + 24, .22); },
    gift(i: number) { ready()?.strike(tune.chord[i % 4], .3); },
    swirl(amount: number) { ready()?.swirl(amount); },
    destroy() { dead = true; clearTimeout(timer); void ctx?.close().catch(() => {}); },
  };
}
