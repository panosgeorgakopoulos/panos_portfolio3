// The card's only animation loop: snow and confetti behind the card, plus a gentle tilt that follows the pointer.
interface Bit { x: number; y: number; vx: number; vy: number; r: number; a: number; age: number; life: number; c: string }
const COLORS = ['#c6f432', '#ff5c5c', '#ffc857', '#f2f7ff', '#8fd8ff'];

export function runStage(cv: HTMLCanvasElement, tilt: HTMLElement) {
  const ctx = cv.getContext('2d')!;
  let w = 0, h = 0, raf = 0, last = performance.now(), tx = 0, ty = 0, gx = 0, gy = 0, pointer = false;
  let bits: Bit[] = [];
  const flakes = Array.from({ length: 70 }, (_, i) => ({ x: Math.random(), y: Math.random(), z: 0.4 + (i % 3) * 0.3, ph: Math.random() * 7 }));
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    w = cv.clientWidth; h = cv.clientHeight;
    cv.width = w * dpr; cv.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  const move = (e: PointerEvent) => { if (e.pointerType === 'mouse') { pointer = true; gx = e.clientX / w - 0.5; gy = e.clientY / h - 0.5; } };
  window.addEventListener('resize', resize);
  window.addEventListener('pointermove', move, { passive: true });

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.04, (now - last) / 1000);
    last = now;
    if (!pointer) { gx = Math.sin(now / 1900) * 0.28; gy = Math.cos(now / 2600) * 0.2; }
    tx += (gx - tx) * Math.min(1, dt * 4); ty += (gy - ty) * Math.min(1, dt * 4);
    tilt.style.transform = `rotateX(${(-ty * 9).toFixed(2)}deg) rotateY(${(tx * 13).toFixed(2)}deg)`;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#f2f7ff'; ctx.globalAlpha = 0.65; ctx.beginPath();
    for (const f of flakes) {
      f.y += (34 * f.z * dt) / h; if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
      const x = f.x * w + Math.sin(now / 1500 + f.ph) * 14, y = f.y * h, r = f.z * 2.2;
      ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.3);
    }
    ctx.fill();
    if (bits.length) {
      bits = bits.filter(b => (b.age += dt) < b.life);
      for (const b of bits) {
        b.vy += 520 * dt; b.vx *= 1 - 1.3 * dt; b.vy *= 1 - 0.9 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += 7 * dt;
        const c = Math.cos(b.a), s = Math.sin(b.a), k = Math.cos(b.a * 1.7);
        ctx.globalAlpha = Math.min(1, (b.life - b.age) * 2); ctx.fillStyle = b.c;
        ctx.beginPath();
        ctx.moveTo(b.x - c * b.r - s * b.r * k * 0.5, b.y - s * b.r + c * b.r * k * 0.5); ctx.lineTo(b.x + c * b.r - s * b.r * k * 0.5, b.y + s * b.r + c * b.r * k * 0.5);
        ctx.lineTo(b.x + c * b.r + s * b.r * k * 0.5, b.y + s * b.r - c * b.r * k * 0.5); ctx.lineTo(b.x - c * b.r + s * b.r * k * 0.5, b.y - s * b.r - c * b.r * k * 0.5);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  };
  raf = requestAnimationFrame(frame);
  return {
    burst() {
      for (let i = 0; i < 130; i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6, v = 380 + Math.random() * 620;
        bits.push({ x: w / 2, y: h / 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 4 + Math.random() * 4, a: Math.random() * 6, age: 0, life: 2 + Math.random() * 1.4, c: COLORS[i % 5] });
      }
    },
    stop() { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); window.removeEventListener('pointermove', move); },
  };
}
