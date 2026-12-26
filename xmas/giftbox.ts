// The gift at the end of the page: a small box in perspective on a 2D canvas. One number, `u`, is the whole story in
// seconds: it trembles, the lid pops off and lands against the box, a snow globe rises out. Closing plays it backwards.

const CX = 130, GROUND = 312, S = 84, POP = 0.62, LAND = POP + 0.86, RISE = POP + 0.1;
export const END = 2.5;
export { POP };

type V = [number, number, number];
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

const CY = Math.cos(-0.52), SY = Math.sin(-0.52), CP = Math.cos(0.3), SP = Math.sin(0.3);
/** turns a direction towards the viewer; +z comes out of the page */
const turn = ([x, y, z]: V): V => { const X = x * CY + z * SY, Z = -x * SY + z * CY; return [X, y * CP - Z * SP, y * SP + Z * CP]; };
const see = (p: V) => { const [x, y, z] = turn(p), k = S / (1 - z * 0.07); return { x: CX + x * k, y: GROUND - y * k }; };

const PAPER = [24, 98, 64], SATIN = [198, 244, 50], LIGHT = [-0.36, 0.78, 0.51];
const tint = (c: number[], k: number, warm = 0) => `rgb(${c.map((v, i) => Math.round(Math.min(255, v * k + warm * [255, 176, 84][i]))).join()})`;

/** a box standing at `o`, turned by `rot` round the axis that points at the viewer's right shoulder, squashed by `sq` */
interface Box { o: V; rot: number; w: number; h: number; sq: number }
const place = (b: Box) => {
  const c = Math.cos(b.rot), s = Math.sin(b.rot), wide = 1 / Math.sqrt(b.sq);
  return { at: ([x, y, z]: V): V => { const X = x * wide, Y = y * b.sq; return [b.o[0] + X * c - Y * s, b.o[1] + X * s + Y * c, b.o[2] + z * wide]; }, dir: ([x, y, z]: V): V => [x * c - y * s, x * s + y * c, z] };
};

function quad(g: CanvasRenderingContext2D, pts: V[]) {
  g.beginPath();
  pts.forEach((p, i) => { const q = see(p); if (i) g.lineTo(q.x, q.y); else g.moveTo(q.x, q.y); });
  g.closePath();
}

// the five faces that can be seen: normal, and a map from (u, v) in -1..1 to the face
const FACES: { n: V; at: (u: number, v: number, w: number, h: number) => V }[] = [
  { n: [0, 0, 1], at: (u, v, w, h) => [u * w, (v + 1) / 2 * h, w] },
  { n: [1, 0, 0], at: (u, v, w, h) => [w, (v + 1) / 2 * h, -u * w] },
  { n: [0, 0, -1], at: (u, v, w, h) => [-u * w, (v + 1) / 2 * h, -w] },
  { n: [-1, 0, 0], at: (u, v, w, h) => [-w, (v + 1) / 2 * h, u * w] },
  { n: [0, 1, 0], at: (u, v, w, h) => [u * w, h, -v * w] },
  { n: [0, -1, 0], at: (u, v, w) => [u * w, 0, v * w] },
];

function wrapped(g: CanvasRenderingContext2D, b: Box, warm: number, skip: number[] = []) {
  const { at, dir } = place(b), band = 0.085;
  FACES.forEach((f, i) => {
    if (skip.includes(i)) return;
    const n = dir(f.n); if (turn(n)[2] <= 0.02) return;
    const k = 0.42 + 0.85 * Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
    const P = (u: number, v: number) => at(f.at(u, v, b.w, b.h));
    const a = see(P(0, 1)), z = see(P(0, -1)), side = i < 4;
    const fill = (c: number[], hi: number, lo: number, w: number) => { const l = g.createLinearGradient(a.x, a.y, z.x, z.y); l.addColorStop(0, tint(c, k * hi, w)); l.addColorStop(1, tint(c, k * lo, w * 0.35)); return l; };
    const own = i === 5 ? warm * 1.6 : warm;
    quad(g, [P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)]); g.fillStyle = fill(PAPER, 1.25, side ? 0.72 : 1.0, own * 0.22); g.fill();
    // little stars printed on the paper
    if (i !== 5) {
      g.fillStyle = `rgba(214,240,190,${0.2 + 0.12 * k})`;
      const rows = Math.max(1, Math.round(b.h * 5));
      const ny = side ? rows : 5;
      for (let r = 0; r < ny; r++) for (let c = 0; c < 6; c++) {
        const u = -0.86 + c * 0.344 + (r % 2 ? 0.12 : -0.05), v = -1 + (r + 0.5) * 2 / ny; if (Math.abs(u) > 0.94) continue;
        const q = see(P(u, v)); g.beginPath(); g.arc(q.x, q.y, (r + c) % 3 ? 0.9 : 1.5, 0, 7); g.fill();
      }
    }
    // satin: lighter down its middle
    const r = band / b.w;
    const strip = (u0: number, u1: number, across: boolean) => {
      for (const [p, q, m] of [[u0, u1, 0.72], [mix(u0, u1, 0.16), mix(u0, u1, 0.84), 0.9], [mix(u0, u1, 0.28), mix(u0, u1, 0.52), 1.12]]) {
        quad(g, across ? [P(-1, p), P(1, p), P(1, q), P(-1, q)] : [P(p, -1), P(q, -1), P(q, 1), P(p, 1)]);
        g.fillStyle = fill(SATIN, m, side ? m * 0.78 : m, own * 0.12); g.fill();
      }
    };
    if (i !== 5) strip(-r, r, false);
    if (i === 4) strip(-r, r, true);
    // a lit upper edge
    if (side) { const p = see(P(-1, 1)), q = see(P(1, 1)); g.strokeStyle = `rgba(220,255,225,${0.16 + 0.2 * k})`; g.lineWidth = 1; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke(); }
  });
}

/** loops and tails of the bow; `flop` presses them down (+) or throws them up (-) */
function bow(g: CanvasRenderingContext2D, lid: Box, flop: number) {
  const { at } = place(lid), a = see(at([0, lid.h, 0])), up = see(at([0, lid.h + 0.3, 0])), len = Math.hypot(up.x - a.x, up.y - a.y) / (0.3 * S);
  g.save(); g.translate(a.x, a.y); g.rotate(Math.atan2(up.x - a.x, a.y - up.y)); g.scale(1, 0.5 + 0.5 * len);
  const satin = (x0: number, y0: number, x1: number, y1: number, m: number) => { const l = g.createLinearGradient(x0, y0, x1, y1); l.addColorStop(0, tint(SATIN, 0.5 * m)); l.addColorStop(0.45, tint(SATIN, 1.12 * m)); l.addColorStop(1, tint(SATIN, 0.72 * m)); return l; };
  for (const s of [-1, 1]) {
    g.save(); g.scale(s, 1); g.rotate(flop * 0.3);
    // tail
    g.beginPath(); g.moveTo(1, -3); g.bezierCurveTo(10, 0, 16, 1, 25, 9); g.lineTo(19, 9.5); g.lineTo(17, 14); g.bezierCurveTo(12, 6, 6, 3, 0, 1); g.closePath(); g.fillStyle = satin(0, 0, 24, 12, 0.8); g.fill();
    // back of the loop, then its front, which leaves the opening visible
    g.beginPath(); g.moveTo(0, -4); g.bezierCurveTo(9, -31, 33, -34, 32, -18); g.bezierCurveTo(31, -7, 13, -3, 0, -3); g.closePath(); g.fillStyle = tint(SATIN, 0.36); g.fill();
    g.beginPath(); g.moveTo(0, -5); g.bezierCurveTo(8, -34, 37, -38, 35, -19); g.bezierCurveTo(34, -6, 14, -1, 0, -2);
    g.bezierCurveTo(12, -7, 25, -11, 26, -18); g.bezierCurveTo(26, -26, 10, -22, 0, -5); g.closePath(); g.fillStyle = satin(2, -4, 34, -26, 1); g.fill();
    g.restore();
  }
  g.beginPath(); g.ellipse(0, -5, 6.5, 5.5, 0, 0, 7); g.fillStyle = satin(-6, -9, 6, 0, 1.05); g.fill();
  g.restore();
}

function lidAt(u: number, peek: number, wiggle: number): Box {
  const lid: Box = { o: [0, 0.8, 0], rot: 0, w: 0.555, h: 0.2, sq: 1 };
  if (u < POP) {
    const n = smooth(0.05, POP, u); // the seam opens in shivers
    lid.o = [Math.sin(u * 71) * 0.012 * n, 0.8 + 0.05 * n * (0.5 + 0.5 * Math.abs(Math.sin(u * 34))) + peek * 0.07 + Math.abs(wiggle) * 0.05, 0];
    lid.rot = Math.sin(u * 52) * 0.05 * n - peek * 0.07 + wiggle * 0.07;
    return lid;
  }
  // leaning on the box at the end: a third of a turn, after one whole one in the air
  const t = clamp((u - POP) / (LAND - POP)), after = Math.max(0, u - LAND), rest = -1.05;
  const knock = after > 0 ? Math.exp(-after * 6) * Math.sin(after * 21) : 0;
  lid.rot = mix(0, rest - Math.PI * 2, 1 - Math.pow(1 - t, 1.35)) - knock * 0.13;
  lid.o = [mix(0, 0.8, t), mix(0.86, 0.47, t) + 4 * 1.42 * t * (1 - t), mix(0, 0.16, t)];
  if (after > 0) lid.o[1] += Math.abs(knock) * 0.06;
  return lid;
}

/** how bright the light from the box is, 0 to about 1.4 */
export function glowAt(u: number, clock: number, peek: number, wiggle: number) {
  return u < POP ? 0.5 * smooth(0.05, POP, u) + 0.45 * peek + 0.5 * Math.abs(wiggle) : 0.62 + 0.75 * Math.exp(-(u - POP) * 2.6) + 0.05 * Math.sin(clock * 2.1);
}

export interface Scene { u: number; clock: number; peek: number; wiggle: number; globe: HTMLImageElement | null }

/** in a frame of its own: the box stands at 130, 312 and needs 280 x 350 */
export function drawGift(g: CanvasRenderingContext2D, { u, clock, peek, wiggle, globe }: Scene) {
  const since = u - POP, open = smooth(0, 0.12, since);
  // it crouches, springs up with the lid and settles
  const crouch = 0.13 * smooth(0.25, POP - 0.06, u) * (1 - smooth(POP - 0.03, POP + 0.05, u));
  const spring = since > 0 ? 0.13 * Math.exp(-since * 6.5) * Math.sin(since * 24) : 0;
  const n = u < POP ? smooth(0.05, POP, u) : 0;
  const box: Box = { o: [Math.sin(u * 63) * 0.014 * n, 0, 0], rot: wiggle * 0.045 + Math.sin(u * 47) * 0.02 * n, w: 0.5, h: 0.8, sq: 1 - crouch + spring };
  const lid = lidAt(u, peek, wiggle); if (u < POP) { lid.o[1] *= 1 - crouch; lid.sq = 1 - crouch * 0.6; }
  const glow = glowAt(u, clock, peek, wiggle);

  // light on the ground, and the shadow the box stands in
  const foot = see([0, 0, 0]);
  g.save(); g.translate(foot.x, foot.y + 2); g.scale(1, 0.26);
  let r = g.createRadialGradient(0, 0, 0, 0, 0, 118); r.addColorStop(0, `rgba(255,190,96,${0.34 * glow * open})`); r.addColorStop(1, 'rgba(255,190,96,0)');
  g.fillStyle = r; g.fillRect(-120, -120, 240, 240);
  r = g.createRadialGradient(0, 0, 30, 0, 0, 78); r.addColorStop(0, 'rgba(12,20,48,.62)'); r.addColorStop(1, 'rgba(12,20,48,0)'); g.fillStyle = r; g.fillRect(-80, -80, 160, 160);
  g.restore();

  const { at } = place(box), w = box.w, h = box.h, rim = see(at([0, h, 0]));
  const lidBehind = u >= POP && since < 0.2; // it leaves through the light
  const drawLid = () => {
    const top = turn(place(lid).dir([0, 1, 0]))[2] > -0.12, speed = u < POP ? Math.sin(u * 40) * 0.5 * n : Math.max(-1, 1 - since * 2.6) * (1 - smooth(LAND, LAND + 0.3, u));
    const flop = u < POP ? speed + peek * 0.3 : speed + (u > LAND ? Math.exp(-(u - LAND) * 5) * Math.sin((u - LAND) * 24) * 0.8 : 0);
    if (!top) bow(g, lid, flop);
    wrapped(g, lid, u < POP ? glow * 0.7 : glow * 0.6 * open);
    if (top) bow(g, lid, flop);
  };

  if (open > 0) {
    // inside: the two far walls, lit from below
    for (const [a, b] of [[[-w, 0, -w], [w, 0, -w]], [[-w, 0, w], [-w, 0, -w]]] as V[][]) {
      const A = at([a[0], h, a[2]]), B = at([b[0], h, b[2]]);
      quad(g, [A, B, at([b[0], 0.1, b[2]]), at([a[0], 0.1, a[2]])]);
      const l = g.createLinearGradient(0, rim.y - 16, 0, rim.y + 40); l.addColorStop(0, tint([120, 92, 44], 0.7 + glow * 0.5)); l.addColorStop(1, tint([255, 214, 140], 0.6 + glow * 0.4)); g.fillStyle = l; g.fill();
    }
    // beams
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 8; i++) {
      const a = (i - 3.5) * 0.19 + Math.sin(clock * 0.5 + i * 1.9) * 0.06, long = (92 + 70 * Math.abs(Math.sin(i * 2.3 + 0.6))) * smooth(0, 0.35, since) * (0.72 + 0.28 * Math.min(1.2, glow)), half = 0.035 + 0.03 * Math.abs(Math.sin(i * 4.1));
      const x0 = rim.x + (i - 3.5) * 8, y0 = rim.y + 6, l = g.createRadialGradient(x0, y0, 0, x0, y0, long);
      const s = glow * (0.2 + 0.1 * Math.sin(clock * 1.3 + i * 2.7)); l.addColorStop(0, `rgba(255,212,130,${s})`); l.addColorStop(1, 'rgba(255,190,90,0)');
      g.fillStyle = l; g.beginPath(); g.moveTo(x0 - 5, y0); g.lineTo(x0 + Math.sin(a - half) * long, y0 - Math.cos(a - half) * long); g.lineTo(x0 + Math.sin(a + half) * long, y0 - Math.cos(a + half) * long); g.lineTo(x0 + 5, y0); g.fill();
    }
    const halo = g.createRadialGradient(rim.x, rim.y, 0, rim.x, rim.y, 112); halo.addColorStop(0, `rgba(255,214,140,${0.62 * Math.min(1.3, glow)})`); halo.addColorStop(0.3, `rgba(255,190,96,${0.2 * glow})`); halo.addColorStop(1, 'rgba(255,180,80,0)');
    g.fillStyle = halo; g.fillRect(rim.x - 112, rim.y - 112, 224, 224);
    g.restore();
  }
  if (lidBehind) drawLid();

  // the present itself
  const up = clamp((u - RISE) / 1.15);
  if (globe && up > 0) {
    const e = 1 + 2.1 * Math.pow(up - 1, 3) + 1.1 * Math.pow(up - 1, 2), settle = smooth(0.75, 1, up);
    const wide = mix(58, 124, smooth(0.25, 0.95, up)), tall = wide * globe.naturalHeight / globe.naturalWidth;
    const x = rim.x, bottom = mix(rim.y + 74, rim.y - 13, e) + Math.sin(clock * 1.5) * 2.6 * settle;
    g.save(); g.translate(x, bottom); g.rotate((Math.sin(clock * 0.9) * 0.018 + Math.sin(up * 9) * 0.07 * (1 - up)) * 1);
    g.drawImage(globe, -wide / 2, -tall, wide, tall);
    // snow in the glass: shaken by the ride, then it settles into a slow fall
    const R = wide * 0.45, cy = -tall + wide * 0.5, storm = Math.exp(-Math.max(0, since - 0.5) * 0.9);
    g.beginPath(); g.arc(0, cy, R, 0, 7); g.clip(); g.fillStyle = '#fff';
    for (let i = 0; i < 34; i++) {
      const s1 = Math.sin(i * 12.9898) * 43758.5453, s2 = Math.sin(i * 78.233) * 24634.6345, a = s1 - Math.floor(s1), b = s2 - Math.floor(s2);
      const fall = (b + clock * (0.07 + 0.05 * a)) % 1, swirl = clock * 3 + i;
      g.globalAlpha = (i % 3 ? 0.55 : 0.95) * Math.min(1, fall * 6, (1 - fall) * 8) * (i < 16 ? 1 : storm);
      g.beginPath(); g.arc((a * 2 - 1) * R * 0.86 + Math.cos(swirl) * 9 * storm + Math.sin(clock * 0.8 + i) * 2, cy - R + fall * R * 1.62 + Math.sin(swirl) * 9 * storm, 0.6 + (i % 4) * 0.28, 0, 7); g.fill();
    }
    g.globalAlpha = 1; g.restore();
    // warm light from the box on its foot
    g.save(); g.globalCompositeOperation = 'lighter'; const l = g.createRadialGradient(x, rim.y + 4, 0, x, rim.y + 4, 46); l.addColorStop(0, `rgba(255,196,110,${0.4 * glow})`); l.addColorStop(1, 'rgba(255,190,100,0)'); g.fillStyle = l; g.fillRect(x - 46, rim.y - 42, 92, 92); g.restore();
  }

  wrapped(g, box, open * glow * 0.32, [4, 5]);
  if (u < POP) {
    // light through the seam
    if (glow > 0.01) {
      g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineJoin = 'round';
      const p = [see(at([-w, h, w])), see(at([w, h, w])), see(at([w, h, -w]))];
      for (const [wd, a] of [[15, 0.1], [7, 0.22], [2.4, 0.95]]) { g.strokeStyle = `rgba(255,214,128,${a * Math.min(1, glow * 1.7)})`; g.lineWidth = wd; g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y))); g.stroke(); }
      g.restore();
    }
    drawLid();
  } else {
    // sparks drifting up out of the box
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 16; i++) {
      const life = (clock * (0.22 + (i % 5) * 0.035) + i * 0.618) % 1, x = rim.x + Math.sin(i * 7.3) * 30 + Math.sin(clock * 1.2 + i * 2) * 9 + Math.sin(i * 7.3) * 34 * life, y = rim.y + 4 - life * 150;
      g.globalAlpha = open * Math.sin(life * Math.PI) * (0.45 + 0.55 * Math.sin(clock * 9 + i * 3) ** 2); g.fillStyle = i % 3 ? '#ffd27a' : '#e9ffb0'; g.beginPath(); g.arc(x, y, 0.8 + (i % 3) * 0.4, 0, 7); g.fill();
    }
    g.restore();
    if (!lidBehind) drawLid();
  }
}
