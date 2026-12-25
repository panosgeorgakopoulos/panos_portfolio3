import { still } from './season';

// Short-lived particles over the page: gift confetti and the bot's snow trail. The canvas exists only while something moves.
interface Bit { x: number; y: number; vx: number; vy: number; g: number; r: number; life: number; age: number; c: string; snow: boolean; a: number }
const COLORS = ['#c6f432', '#ff5c5c', '#ffc857', '#f2f7ff', '#8fd8ff'];
let bits: Bit[] = [], cv: HTMLCanvasElement | null = null, raf = 0;

function start() {
  if (cv) return;
  cv = document.createElement('canvas');
  cv.className = 'xmas-fx';
  cv.setAttribute('aria-hidden', 'true');
  document.body.append(cv);
  const ctx = cv.getContext('2d')!;
  cv.width = innerWidth; cv.height = innerHeight;
  let last = performance.now();
  const frame = (now: number) => {
    const dt = Math.min(0.04, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, cv!.width, cv!.height);
    bits = bits.filter(b => (b.age += dt) < b.life);
    for (const b of bits) {
      b.vy += b.g * dt; b.vx *= 1 - dt * 1.4; b.vy *= 1 - dt * 0.7;
      b.x += b.vx * dt; b.y += b.vy * dt; b.a += dt * 6;
      ctx.globalAlpha = Math.min(1, (b.life - b.age) * 2);
      ctx.fillStyle = b.c;
      if (b.snow) { ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 6.3); ctx.fill(); }
      else { ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a); ctx.fillRect(-b.r, -b.r * 0.5 * Math.cos(b.a), b.r * 2, b.r * Math.cos(b.a)); ctx.restore(); }
    }
    if (bits.length) raf = requestAnimationFrame(frame);
    else { cancelAnimationFrame(raf); cv!.remove(); cv = null; }
  };
  raf = requestAnimationFrame(frame);
}

export function confetti(x: number, y: number) {
  if (still()) return;
  for (let i = 0; i < 110; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2, v = 260 + Math.random() * 560;
    bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 620, r: 3 + Math.random() * 4, life: 1.8 + Math.random() * 1.2, age: 0, c: COLORS[i % COLORS.length], snow: false, a: Math.random() * 6 });
  }
  start();
}

/** Follows an element for as long as it flies, shedding snow. */
export function snowTrail(el: Element, ms: number) {
  if (still()) return;
  const t0 = performance.now();
  const shed = (now: number) => {
    const r = el.getBoundingClientRect();
    if (r.bottom > 0) for (let i = 0; i < 4; i++) bits.push({ x: r.left + Math.random() * r.width, y: r.bottom - 6, vx: (Math.random() - 0.5) * 60, vy: 40 + Math.random() * 60, g: 50, r: 1.2 + Math.random() * 2.6, life: 1 + Math.random(), age: 0, c: '#f2f7ff', snow: true, a: 0 });
    start();
    if (now - t0 < ms) requestAnimationFrame(shed);
  };
  requestAnimationFrame(shed);
}
