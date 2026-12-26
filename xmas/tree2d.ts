import type { NetNode } from '../lib/net';

// The same tree as tree.ts for the 2D network (reduced motion, or no WebGL): seen from the 3D camera's place, painted
// once and still. Without three.js, which those visitors never load, so the shape is written down here again.

const TOP = 2.6, BASE = -2.3, WIDE = 2.25, HW = 2.75, HH = 3.45, TAN = Math.tan((16 * Math.PI) / 180), PITCH = 0.08;
const RING = [{ y: -1.95, r: 2.2 }, { y: -0.75, r: 1.68 }, { y: 0.5, r: 1.12 }, { y: 1.45, r: 0.66 }];
export const BAUBLES = ['#ff5c5c', '#ffc857', '#8fd8ff', '#c6f432'];

export interface Tree2D { picture: HTMLCanvasElement; z: number[]; r: number[] }

/** Hangs the nodes on the tree (sets their x and y) and paints everything behind them. */
export function plantTree(nodes: NetNode[], w: number, h: number, dpr: number, vertical: boolean): Tree2D {
  const dist = Math.max(HH / TAN + (vertical ? 1.2 : 1.9), HW / (TAN * (w / h))) + 0.9;
  const cos = Math.cos(PITCH), sin = Math.sin(PITCH);
  const see = (x: number, y: number, z: number) => {
    const Y = y * cos - z * sin + 0.3, Z = y * sin + z * cos, k = h / 2 / (TAN * (dist - Z));
    return { x: w / 2 + x * k, y: h / 2 - Y * k, z: Z, k };
  };
  let seed = 7;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; // the same tree on every redraw

  const picture = document.createElement('canvas');
  picture.width = Math.max(1, Math.round(w * dpr)); picture.height = Math.max(1, Math.round(h * dpr));
  const g = picture.getContext('2d')!;
  g.scale(dpr, dpr);
  const dot = (p: { x: number; y: number; k: number }, size: number, colour: string, alpha: number) => {
    g.globalAlpha = alpha; g.fillStyle = colour; g.beginPath(); g.arc(p.x, p.y, Math.max(0.5, (size * p.k) / 2), 0, 7); g.fill();
  };
  const glow = (p: { x: number; y: number }, r: number, colour: string, alpha: number) => {
    const f = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    f.addColorStop(0, colour); f.addColorStop(0.25, `${colour}73`); f.addColorStop(1, `${colour}00`);
    g.globalAlpha = alpha; g.fillStyle = f; g.fillRect(p.x - r, p.y - r, r * 2, r * 2);
  };

  for (let i = 0; i < 180; i++) { const a = rnd() * 6.283; dot(see(Math.sin(a) * 0.2, BASE - rnd() * 0.6, Math.cos(a) * 0.2), 0.05, '#5c4030', 0.8); }
  for (let i = 0, n = vertical ? 3600 : 7000; i < n; i++) {
    const k = Math.sqrt(rnd()), tier = (k * 5) % 1, a = rnd() * 6.283;
    const r = WIDE * (0.05 + k * 0.95) * (0.68 + 0.38 * tier) * (0.55 + 0.45 * Math.sqrt(rnd()));
    const snow = tier > 0.86 && rnd() < 0.4;
    dot(see(Math.sin(a) * r, TOP - k * (TOP - BASE) - (r / WIDE) * 0.16, Math.cos(a) * r), 0.036,
      snow ? '#dfeaf2' : `hsl(${135 + rnd() * 18} 38% ${17 + tier * 15 + rnd() * 9}%)`, snow ? 0.42 : 0.6);
  }
  g.globalCompositeOperation = 'lighter';
  const COUNT = vertical ? 90 : 150;
  for (let i = 0; i < COUNT; i++) {
    const k = 0.05 + 0.93 * Math.sqrt(i / COUNT), a = k * Math.PI * 13, r = WIDE * k * 0.98, p = see(Math.sin(a) * r, TOP - k * (TOP - BASE), Math.cos(a) * r);
    glow(p, 0.13 * p.k, BAUBLES[i % 4], (p.z > 0 ? 0.9 : 0.4) * (0.45 + 0.55 * rnd()));
  }
  const top = see(0, TOP + 0.22, 0);
  glow(top, 0.95 * top.k, BAUBLES[3], 0.45);
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.fillStyle = BAUBLES[3]; g.beginPath();
  for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, r = (i % 2 ? 0.116 : 0.28) * top.k; g.lineTo(top.x + Math.cos(a) * r, top.y + Math.sin(a) * r); }
  g.fill();

  const z: number[] = [], r: number[] = [];
  nodes.forEach((n, i) => {
    const ring = RING[n.layer], a = (n.index / nodes.filter(o => o.layer === n.layer).length) * Math.PI * 2 + n.layer * 0.55;
    const p = see(Math.sin(a) * ring.r, ring.y + (n.layer === 3 ? (n.index - 1) * 0.36 : n.layer === 2 ? (n.index % 2 ? 0.17 : -0.17) : 0), Math.cos(a) * ring.r);
    n.x = p.x; n.y = p.y; z[i] = p.z;
    r[i] = (n.layer === 1 ? (n.id === 'laygrounded' ? 0.42 : 0.34) : 0.28) * 0.42 * p.k;
  });
  return { picture, z, r };
}

export function bauble(g: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string) {
  g.fillStyle = colour; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  const s = g.createRadialGradient(x - r * 0.33, y - r * 0.42, 0, x, y, r * 1.05);
  s.addColorStop(0, 'rgba(255,255,255,.7)'); s.addColorStop(0.3, 'rgba(255,255,255,0)'); s.addColorStop(1, 'rgba(4,8,12,.6)');
  g.fillStyle = s; g.fill();
}
