import React, { useEffect, useRef } from 'react';
import { still } from './season';

// Three depths of flakes on a canvas. The pointer nudges the wind.
const Snow: React.FC<{ className?: string; density?: number }> = ({ className = 'xmas-snow', density = 1 }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (still()) return;
    const cv = ref.current!, ctx = cv.getContext('2d')!;
    let w = 0, h = 0, wind = 0, goal = 0, px = -1, raf = 0, last = performance.now(), scroll = window.scrollY;
    type Flake = { x: number; y: number; z: number; r: number; ph: number };
    const flakes: Flake[] = [];
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = cv.clientWidth; h = cv.clientHeight;
      cv.width = w * dpr; cv.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const want = Math.round(Math.min(w < 700 ? 60 : 170, (w * h) / 7500) * density);
      while (flakes.length < want) {
        const z = flakes.length % 3;
        flakes.push({ x: Math.random() * w, y: Math.random() * h, z, r: 0.9 + z * 0.75 + Math.random() * 0.6, ph: Math.random() * 7 });
      }
      flakes.length = want;
    };
    resize();
    const onMove = (e: PointerEvent) => {
      if (px >= 0) goal = Math.max(-70, Math.min(70, goal + (e.clientX - px) * 0.35));
      px = e.clientX;
    };
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      raf = requestAnimationFrame(frame);
      goal *= 1 - dt * 0.8;
      wind += (goal - wind) * Math.min(1, dt * 3);
      const dy = window.scrollY - scroll;
      scroll = window.scrollY;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#f2f7ff';
      for (let z = 0; z < 3; z++) {
        ctx.globalAlpha = 0.3 + z * 0.22;
        ctx.beginPath();
        for (const f of flakes) {
          if (f.z !== z) continue;
          f.y += (20 + z * 17) * dt - dy * (0.05 + z * 0.06);
          f.x += (Math.sin(now / 1400 + f.ph) * 9 + wind * (0.5 + z * 0.4)) * dt;
          f.y = ((f.y + 5) % (h + 10) + h + 10) % (h + 10) - 5;
          f.x = ((f.x + 5) % (w + 10) + w + 10) % (w + 10) - 5;
          ctx.moveTo(f.x + f.r, f.y);
          ctx.arc(f.x, f.y, f.r, 0, 6.3);
        }
        ctx.fill();
      }
    };
    raf = requestAnimationFrame(frame);
    const ro = new ResizeObserver(resize);
    ro.observe(cv);
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('pointermove', onMove); };
  }, [density]);
  return <canvas ref={ref} className={className} aria-hidden />;
};
export default Snow;
