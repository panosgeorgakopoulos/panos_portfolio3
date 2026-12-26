// The corner at the end of the page: Panos and his present in one snowdrift, under one light. He is the picture from
// the snow globe, in two layers so the arm can move; only light, shadow and snow are added to it.
import { POP, drawGift, glowAt } from './giftbox';
import { PIVOT, WAVE_LENGTH, wave, type Pose } from './globe/figure';

export const VIEW = { w: 460, h: 376 };
export const GIFT_AT = 300; // the middle of the box
const GROUND = 322, FIG = { w: 168, h: 267, x: 40, y: GROUND + 16 - 267 };

export interface Cast { body: HTMLImageElement; arm: HTMLImageElement; globe: HTMLImageElement }
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const noise = (i: number) => { const s = Math.sin(i * 127.1) * 43758.5453; return s - Math.floor(s); };
const sheet = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

// ---------- the drift ----------
const hill = (x: number, at: number, wide: number) => Math.exp(-(((x - at) / wide) ** 2));
const farEdge = (x: number) => GROUND + 26 - 44 * hill(x, 205, 175) - 7 * hill(x, 70, 40) + 1.6 * Math.sin(x * 0.055);
const nearEdge = (x: number) => GROUND + 33 - 36 * hill(x, 118, 88) - 13 * hill(x, 300, 92) + 1.5 * Math.sin(x * 0.07 + 1);

function drift(k: number, edge: (x: number) => number, near: boolean) {
  const c = sheet(VIEW.w * k, VIEW.h * k), g = c.getContext('2d')!;
  g.scale(k, k);
  g.beginPath(); g.moveTo(0, VIEW.h); for (let x = 0; x <= VIEW.w; x += 3) g.lineTo(x, edge(x)); g.lineTo(VIEW.w, VIEW.h); g.closePath();
  const l = g.createLinearGradient(0, GROUND - 24, 0, GROUND + 44);
  if (near) { l.addColorStop(0, '#dfe9fa'); l.addColorStop(0.35, '#a9bbdc'); l.addColorStop(1, '#4c5f8c'); } else { l.addColorStop(0, '#9fb2d6'); l.addColorStop(1, '#5a6d9a'); }
  g.fillStyle = l; g.fill(); g.save(); g.clip();
  // soft hollows and lit crests, then a few grains that catch the light
  for (let i = 0; i < 26; i++) {
    const x = noise(i + (near ? 0 : 50)) * VIEW.w, y = edge(x) + 5 + noise(i + 9) * 34, r = 16 + noise(i + 3) * 30, lit = i % 2;
    g.save(); g.translate(x, y); g.scale(1, 0.24); const s = g.createRadialGradient(0, 0, 0, 0, 0, r); s.addColorStop(0, lit ? 'rgba(236,243,255,.3)' : 'rgba(58,78,130,.26)'); s.addColorStop(1, lit ? 'rgba(236,243,255,0)' : 'rgba(58,78,130,0)'); g.fillStyle = s; g.fillRect(-r, -r, r * 2, r * 2); g.restore();
  }
  g.fillStyle = '#fff';
  for (let i = 0; i < 90; i++) { const x = noise(i + 200) * VIEW.w; g.globalAlpha = 0.25 + 0.6 * noise(i + 400); g.beginPath(); g.arc(x, edge(x) + 2 + noise(i + 300) * 34, 0.35 + noise(i + 500) * 0.5, 0, 7); g.fill(); }
  g.globalAlpha = 1; g.restore();
  g.lineWidth = 1.6; g.strokeStyle = near ? 'rgba(244,249,255,.75)' : 'rgba(214,226,250,.5)'; g.beginPath(); for (let x = 0; x <= VIEW.w; x += 3) g.lineTo(x, edge(x) + 0.8); g.stroke();
  // it melts into the page at both ends and below
  g.globalCompositeOperation = 'destination-in';
  const side = g.createLinearGradient(0, 0, VIEW.w, 0); [[0, 0], [0.015, 0], [0.15, 1], [0.8, 1], [0.97, 0], [1, 0]].forEach(([p, a]) => side.addColorStop(p, `rgba(0,0,0,${a})`)); g.fillStyle = side; g.fillRect(0, 0, VIEW.w, VIEW.h);
  const down = g.createLinearGradient(0, GROUND + 14, 0, GROUND + 50); down.addColorStop(0, '#000'); down.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = down; g.fillRect(0, 0, VIEW.w, VIEW.h);
  return c;
}

// ---------- Panos ----------
/** Snow that has settled on his hair and shoulders: laid along the upper edge of the picture, thicker where it is flat. */
function settled(body: HTMLImageElement, k: number) {
  const W = 176, H = Math.round(W * FIG.h / FIG.w), probe = sheet(W, H), p = probe.getContext('2d', { willReadFrequently: true })!;
  p.drawImage(body, 0, 0, W, H);
  const d = p.getImageData(0, 0, W, H).data, top: number[] = [];
  for (let x = 0; x < W; x++) { let y = 0; while (y < H && d[(y * W + x) * 4 + 3] < 128) y++; top.push(y); }
  const c = sheet(FIG.w * k, FIG.h * k), g = c.getContext('2d')!, s = c.width / W; g.scale(s, s);
  const flat = (x: number) => { const a = top[Math.max(0, x - 4)], b = top[Math.min(W - 1, x + 4)]; return top[x] < H * 0.5 ? 1 - Math.min(1, Math.abs(a - b) / 13) : 0; };
  for (const [dy, colour, grow] of [[1.5, 'rgba(70,92,146,.55)', 0.5], [0, '#c9d8f2', 0], [-1, '#f4f8ff', -0.9]] as [number, string, number][]) {
    g.fillStyle = colour;
    for (let x = 2; x < W - 2; x++) {
      const f = flat(x) * (0.55 + 0.45 * Math.sin(x * 0.21 + Math.sin(x * 0.07) * 2)); if (f < 0.22) continue;
      const r = f * 4.1 + grow; if (r > 0.3) { g.beginPath(); g.ellipse(x, top[x] + dy + 0.6, r * 1.15, r * 0.8, 0, 0, 7); g.fill(); }
    }
  }
  return c;
}

/** The arm straightened along the y axis, so that it can be laid down again in thin slices along a bent line. */
const LEAN = Math.PI / 2 - Math.atan2(0.957, 0.29), HALF = 100, HEAD = 46, LONG = 380;
function straight(arm: HTMLImageElement) {
  const c = sheet(HALF * 2, HEAD + LONG), g = c.getContext('2d')!;
  g.translate(HALF, HEAD); g.rotate(LEAN); g.translate(-PIVOT.x * arm.naturalWidth, -PIVOT.y * arm.naturalHeight); g.drawImage(arm, 0, 0);
  return c;
}

const NEAR_GIFT: Pose = [0.34, 0.16, 0.1], SHOWING: Pose = [0.62, 0.5, 0.22];
const blend = (a: Pose, b: Pose, t: number): Pose => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** a hand by the present; when it opens he pulls back, waves, and ends up showing the globe */
function pose(u: number, since: number, clock: number, fold: number): Pose {
  const breath = Math.sin(clock * 1.3) * 0.018, flinch = smooth(0.1, 0.5, u);
  let p = blend(NEAR_GIFT, [0.02, 0.1, 0], flinch);
  const t = since - 0.12;
  if (t > 0) { const w = wave(t), end = smooth(WAVE_LENGTH - 1.25, WAVE_LENGTH - 0.2, t), base = blend(p, SHOWING, end); p = [Math.max(w[0], base[0]), Math.max(w[1], base[1] * end) + (w[1] < 0 ? w[1] : 0), w[2] + base[2] * end]; }
  if (fold > 0) p = blend(p, NEAR_GIFT, smooth(0, 1, fold)); // wrapped up again: straight back to where it was
  return [p[0] + breath, p[1] + breath, p[2]];
}

export function createScene(cast: Cast, k: number) {
  const far = drift(k, farEdge, false), near = drift(k, nearEdge, true), snow = settled(cast.body, k), limb = straight(cast.arm);
  const M = 60, layer = sheet((FIG.w + M * 2) * k, (FIG.h + M) * k), rim = sheet(layer.width, layer.height), L = layer.getContext('2d')!, E = rim.getContext('2d')!;
  const glowing = sheet(layer.width, layer.height), G = glowing.getContext('2d')!;
  const s = FIG.h / cast.arm.naturalHeight, STEP = 9;

  /** him alone, in the light of the moment */
  function person(p: Pose, glow: number) {
    L.setTransform(1, 0, 0, 1, 0, 0); L.globalCompositeOperation = 'source-over'; L.globalAlpha = 1; L.clearRect(0, 0, layer.width, layer.height);
    const base = () => L.setTransform(k, 0, 0, k, M * k, M * k);
    const turn = (at: number) => { const h = at / cast.arm.naturalHeight; return p[0] + p[1] * smooth(0.07, 0.21, h) + p[2] * smooth(0.215, 0.275, h); };
    let x = PIVOT.x * FIG.w, y = PIVOT.y * FIG.h;
    const slice = (from: number, tall: number, a: number) => { base(); L.translate(x, y); L.rotate(a); L.scale(s, s); const t = Math.min(tall + 1.5, HEAD + LONG - from); L.drawImage(limb, 0, from, HALF * 2, t, -HALF, 0, HALF * 2, t); };
    { const a = -LEAN - turn(0); const x0 = x, y0 = y; x += Math.sin(a) * HEAD * s; y -= Math.cos(a) * HEAD * s; slice(0, HEAD, a); x = x0; y = y0; }
    for (let at = 0; at < LONG; at += STEP) { const a = -LEAN - turn(at + STEP / 2); slice(HEAD + at, STEP, a); x -= Math.sin(a) * STEP * s; y += Math.cos(a) * STEP * s; }
    base(); L.drawImage(cast.body, 0, 0, FIG.w, FIG.h);

    // his edges: a band left over when the silhouette is shifted away from the light
    const edge = (dx: number, dy: number, colour: string, alpha: number) => {
      for (const n of [1, 2, 3]) {
        E.setTransform(1, 0, 0, 1, 0, 0); E.globalAlpha = 1; E.globalCompositeOperation = 'copy'; E.drawImage(layer, 0, 0);
        E.globalCompositeOperation = 'destination-out'; E.drawImage(layer, dx * n * k, dy * n * k);
        E.globalCompositeOperation = 'source-in'; E.fillStyle = colour; E.fillRect(0, 0, rim.width, rim.height);
        G.globalAlpha = alpha / 3; G.drawImage(rim, 0, 0);
      }
    };
    G.setTransform(1, 0, 0, 1, 0, 0); G.globalCompositeOperation = 'source-over'; G.clearRect(0, 0, glowing.width, glowing.height); G.globalCompositeOperation = 'lighter';
    edge(1.1, 1.1, '#a9c6ff', 0.85);
    if (glow > 0.02) edge(-1.5, 0.2, '#ffc069', Math.min(1, glow) * 1.1);

    // night falls on him from the left and below; the snow throws some light back up
    base(); L.globalCompositeOperation = 'source-atop';
    const n = L.createLinearGradient(-6, 40, FIG.w, FIG.h * 0.7); n.addColorStop(0, `rgba(14,26,72,${0.3 - 0.08 * Math.min(1, glow)})`); n.addColorStop(0.55, `rgba(16,28,74,${0.1 - 0.08 * Math.min(1, glow)})`); n.addColorStop(1, `rgba(16,28,74,${0.3 - 0.28 * Math.min(1, glow)})`);
    L.fillStyle = n; L.fillRect(-M, -M, layer.width, layer.height);
    const b = L.createLinearGradient(0, FIG.h * 0.7, 0, FIG.h * 0.96); b.addColorStop(0, 'rgba(150,180,240,0)'); b.addColorStop(1, 'rgba(150,180,240,.34)'); L.fillStyle = b; L.fillRect(-M, 0, layer.width, FIG.h);
    if (glow > 0.02) { const w = L.createRadialGradient(FIG.w + 74, FIG.h * 0.62, 20, FIG.w + 74, FIG.h * 0.62, 190); w.addColorStop(0, `rgba(255,186,92,${0.62 * Math.min(1.2, glow)})`); w.addColorStop(1, 'rgba(255,170,80,0)'); L.globalCompositeOperation = 'lighter'; E.setTransform(1, 0, 0, 1, 0, 0); E.globalAlpha = 1; E.globalCompositeOperation = 'copy'; E.drawImage(layer, 0, 0); E.setTransform(k, 0, 0, k, M * k, M * k); E.globalCompositeOperation = 'source-in'; E.fillStyle = w; E.fillRect(-M, -M, FIG.w + M * 2, FIG.h + M); L.setTransform(1, 0, 0, 1, 0, 0); L.globalAlpha = 0.55; L.drawImage(rim, 0, 0); L.globalAlpha = 1; }
    L.setTransform(1, 0, 0, 1, 0, 0); L.globalCompositeOperation = 'lighter'; L.drawImage(glowing, 0, 0); L.globalCompositeOperation = 'source-over';
    base(); L.drawImage(snow, 0, 0, FIG.w, FIG.h);
    // the cut below the knees never shows, wherever the drift thins out
    L.globalCompositeOperation = 'destination-out'; const cut = L.createLinearGradient(0, FIG.h - 26, 0, FIG.h - 10); cut.addColorStop(0, 'rgba(0,0,0,0)'); cut.addColorStop(1, '#000'); L.fillStyle = cut; L.fillRect(-M, FIG.h - 26, FIG.w + M * 2, 30); L.globalCompositeOperation = 'source-over';
  }

  /** `since`: seconds since the lid flew off, running on while the present is open; `fold`: how far he has put his arm down on closing */
  return (g: CanvasRenderingContext2D, u: number, since: number, clock: number, peek: number, wiggle: number, fold = 0) => {
    const glow = glowAt(u, clock, peek, wiggle), open = u >= POP ? smooth(0, 0.15, u - POP) : 0;
    g.clearRect(0, 0, VIEW.w, VIEW.h);
    g.drawImage(far, 0, 0, VIEW.w, VIEW.h);

    // what they lay on the snow: his shadow falls away from the moon, and from the present once it shines
    const shadow = (x: number, y: number, rx: number, ry: number, a: number) => { g.save(); g.translate(x, y); g.scale(1, ry / rx); const q = g.createRadialGradient(0, 0, 0, 0, 0, rx); q.addColorStop(0, `rgba(14,24,62,${a})`); q.addColorStop(0.5, `rgba(14,24,62,${a * 0.6})`); q.addColorStop(1, 'rgba(14,24,62,0)'); g.fillStyle = q; g.fillRect(-rx, -rx, rx * 2, rx * 2); g.restore(); };
    g.save(); g.globalCompositeOperation = 'source-atop';
    shadow(FIG.x + 86 + 24 * (1 - open), GROUND - 1, 84, 15, 0.6 - 0.2 * open); if (open) shadow(FIG.x + 34, GROUND + 2, 78, 13, 0.55 * open);
    g.restore();

    // he breathes; when it pops he bobs up, knees still in the snow
    const h = since - 0.02, bob = h > 0 && h < 0.8 ? Math.sin((h / 0.8) * Math.PI) * 9 * Math.exp(-h) - 3 * Math.exp(-((h - 0.78) ** 2) * 200) : 0;
    const duck = 0.022 * smooth(0.2, POP, u) * (u < POP ? 1 : Math.max(0, 1 - (u - POP) * 8));
    person(pose(u, since, clock, fold), glow);
    g.save(); g.translate(FIG.x + FIG.w * 0.5, FIG.y + FIG.h - bob);
    g.rotate(Math.sin(clock * 1.05) * 0.008 - 0.02 * smooth(0, 0.3, h) * (1 - smooth(1.6, 2.6, h)) - duck * 0.7);
    g.scale(1, 1 + Math.sin(clock * 1.3) * 0.0035 - duck + bob * 0.0016);
    g.drawImage(layer, -FIG.w / 2 - M, -FIG.h - M, FIG.w + M * 2, FIG.h + M);
    g.restore();

    g.save(); g.translate(GIFT_AT - 130, GROUND - 312); drawGift(g, { u, clock, peek, wiggle, globe: cast.globe }); g.restore();

    // the near side of the drift covers his knees and the foot of the box, and takes the light of the present
    g.drawImage(near, 0, 0, VIEW.w, VIEW.h);
    if (glow > 0.02) {
      g.save(); g.globalCompositeOperation = 'source-atop'; g.beginPath(); g.moveTo(0, VIEW.h); for (let x = 0; x <= VIEW.w; x += 4) g.lineTo(x, nearEdge(x)); g.lineTo(VIEW.w, VIEW.h); g.clip();
      g.translate(GIFT_AT, GROUND + 14); g.scale(1, 0.3); const q = g.createRadialGradient(0, 0, 0, 0, 0, 170); q.addColorStop(0, `rgba(255,190,104,${0.62 * Math.min(1.2, glow)})`); q.addColorStop(1, 'rgba(255,180,90,0)'); g.fillStyle = q; g.fillRect(-170, -170, 340, 340); g.restore();
    }
    // flakes between them and the viewer
    g.fillStyle = '#fff';
    for (let i = 0; i < 16; i++) {
      const a = noise(i + 700), f = (noise(i + 800) + clock * (0.055 + 0.04 * a)) % 1, x = 40 + noise(i + 900) * 380 + Math.sin(clock * 0.7 + i) * 9;
      g.globalAlpha = 0.85 * Math.min(1, f * 7, (1 - f) * 9); g.beginPath(); g.arc(x, 30 + f * (nearEdge(x) - 24), 0.9 + a * 1.3, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
  };
}
