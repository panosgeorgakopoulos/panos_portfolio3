import React, { useEffect, useRef, useState } from 'react';
import { confetti } from './fx';
import { END, POP } from './giftbox';
import { GIFT_AT, VIEW, createScene, type Cast } from './scene';
import { greeting, still } from './season';

const picture = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

const Gift: React.FC = () => {
  const [open, setOpen] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null), btn = useRef<HTMLButtonElement>(null);
  const want = useRef(false), wake = useRef<() => void>(() => {});

  useEffect(() => {
    const c = canvas.current!, g = c.getContext('2d'), b = btn.current!;
    if (!g) return;
    const calm = still();
    let u = 0, since = 0, fold = 0, clock = 0, peek = 0, hover = false, nudge = 0, rest = 3;
    let raf = 0, last = 0, seen = false, asked = false, dead = false, odd = false;
    let cast: Cast | null = null, scene: ReturnType<typeof createScene> | null = null;
    const draw = () => {
      if (!cast) return;
      const w = Math.round(c.clientWidth * Math.min(2, window.devicePixelRatio || 1)); if (w < 2) return;
      if (!scene || c.width !== w) { c.width = w; c.height = Math.round((w * VIEW.h) / VIEW.w); scene = createScene(cast, w / VIEW.w); }
      g.setTransform(c.width / VIEW.w, 0, 0, c.height / VIEW.h, 0, 0);
      scene(g, u, since, clock, peek, nudge > 0 ? Math.sin(nudge * 26) * Math.sin((nudge / 0.8) * Math.PI) : 0, fold);
    };
    const frame = (now: number) => {
      raf = seen && !dead ? requestAnimationFrame(frame) : 0;
      // at rest he only breathes, and thirty frames a second are plenty
      const quiet = !hover && nudge <= 0 && peek < 0.01 && u === 0;
      odd = !odd; if (quiet && odd) return;
      const dt = Math.min(0.05, (now - last) / 1000), was = u; last = now; clock += dt;
      u = want.current ? Math.min(END, u + dt) : Math.max(0, u - dt * 1.8);
      if (want.current && u >= POP) since += dt;
      fold = want.current ? Math.max(0, fold - dt * 4) : u > 0 ? Math.min(1, fold + dt * 2.2) : 0;
      if (u === 0) since = 0;
      peek += ((hover && !want.current ? 1 : 0) - peek) * Math.min(1, dt * 9);
      if (nudge > 0) nudge = Math.max(0, nudge - dt); else if (quiet && (rest -= dt) < 0) { nudge = 0.8; rest = 5; }
      if (was < POP && u >= POP) { const r = c.getBoundingClientRect(); confetti(r.left + (r.width * GIFT_AT) / VIEW.w, r.top + r.height * 0.66); }
      draw();
    };
    const run = () => { if (raf || !seen || calm || !cast) return; last = performance.now(); raf = requestAnimationFrame(frame); };
    const load = () => {
      if (asked) return; asked = true;
      Promise.all(['/xmas/globe/figure-body.webp', '/xmas/globe/figure-arm.webp', '/xmas/gift.webp'].map(picture))
        .then(([body, arm, globe]) => { if (dead) return; cast = { body, arm, globe }; draw(); run(); }, () => { asked = false; });
    };
    wake.current = () => { load(); if (calm) { u = want.current ? END : 0; since = want.current ? 9 : 0; draw(); } else run(); };
    const enter = (e: Event) => { if ((e as PointerEvent).pointerType !== 'touch') hover = true; }, leave = () => { hover = false; };
    b.addEventListener('pointerenter', enter); b.addEventListener('pointerleave', leave);
    const near = new IntersectionObserver(([e]) => { if (e.isIntersecting) load(); }, { rootMargin: '600px' });
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); });
    const ro = new ResizeObserver(() => { if (!raf) draw(); });
    near.observe(c); io.observe(c); ro.observe(c);
    return () => { dead = true; cancelAnimationFrame(raf); near.disconnect(); io.disconnect(); ro.disconnect(); b.removeEventListener('pointerenter', enter); b.removeEventListener('pointerleave', leave); };
  }, []);

  const toggle = () => { want.current = !open; setOpen(!open); wake.current(); };
  return (
    <div className="xmas-corner">
      <div className="xmas-stage">
        <canvas ref={canvas} role="img" aria-label="Panos’s figure in a knitted Christmas sweater, standing in the snow beside a present" />
        <button type="button" ref={btn} className="xmas-gift" onClick={toggle} aria-expanded={open} aria-label={open ? 'Close the gift' : 'Unwrap a gift from Panos'}>
          <span>{open ? 'Wrap it up' : 'Open me'}</span>
        </button>
      </div>
      <p className={`xmas-wish${open ? ' is-open' : ''}`} role="status">
        {open && <><b>{greeting()}!</b> Thanks for scrolling all the way down. Have a brilliant 2027.</>}
      </p>
    </div>
  );
};
export default Gift;
