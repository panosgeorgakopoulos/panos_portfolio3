// Without WebGL2 it is still a New Year card: the same night, globe, name, wish and fireworks, painted once on a 2D canvas.
import type { Globe, GlobeEvent, GlobeOptions, Layout } from './globe';
import { wordPoints } from './show';
import type { Setting } from './words';

const BAKED = 'fallback.webp'; // the plates composited with every light on, without the glass (work-words/bake.py)

export function plainGlobe(canvas: HTMLCanvasElement, opts: GlobeOptions, base: string, setting: () => Setting): Globe {
  const settled: ((i: number) => void)[] = [];
  let l: Layout | null = null, scene: HTMLImageElement | null = null, ink = false;
  const img = new Image();
  const packed = new Promise<void>((ok) => { img.onload = () => { scene = img; draw(); ok(); }; img.onerror = () => ok(); });
  img.src = base + BAKED;

  /** the year and a few shells in full bloom, in the sky round the globe */
  function fireworks(g: CanvasRenderingContext2D, { width, globe: { cx, cy, r } }: Layout) {
    const line = Math.max(1, r / 150), half = Math.min(width * .42, r * 1.05), up = Math.max(half * .34, cy - r * 1.36);
    g.save(); g.beginPath(); g.rect(0, 0, width, cy + r); g.arc(cx, cy, r, 0, 7); g.clip('evenodd');
    g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    for (const [x, y, s, hue, fall] of [[-1.05, -.92, .56, 38, .34], [1.08, -.86, .54, 40, .34], [-1.6, -.62, .36, 356, .10], [1.62, -.55, .36, 205, .10], [-2.2, -.95, .5, 140, .12], [2.25, -.95, .5, 356, .12]]) {
      const X = cx + x * r, Y = cy + y * r, R = s * r; if (X < -R || X > width + R) continue;
      for (let i = 0; i < 74; i++) {
        const a = i * 2.39996, q = Math.sqrt((i + .5) / 74), ex = X + Math.cos(a) * q * R, ey = Y + Math.sin(a) * q * R + R * fall * q, sx = X + (ex - X) * .45, sy = Y + (ey - Y) * .38;
        const tail = g.createLinearGradient(sx, sy, ex, ey); tail.addColorStop(0, `hsla(${hue},95%,60%,0)`); tail.addColorStop(1, `hsla(${hue},95%,72%,.85)`);
        g.strokeStyle = tail; g.lineWidth = line; g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo((sx + ex) / 2, (sy + ey) / 2 - R * fall * .12, ex, ey); g.stroke();
      }
    }
    g.shadowColor = '#ffb04a'; g.shadowBlur = r * .05; g.fillStyle = '#ffe2a8';
    for (const { p } of wordPoints('2027', 520, 700)) { g.beginPath(); g.arc(cx + p[0] * half, up - p[1] * half, line * .95, 0, 7); g.fill(); }
    g.restore();
  }

  function paint(g: CanvasRenderingContext2D, L: Layout, words: boolean) {
    const { cx, cy, r } = L.globe;
    const sky = g.createLinearGradient(0, 0, 0, L.height);
    sky.addColorStop(0, '#050a18'); sky.addColorStop(Math.min(.9, cy / L.height), '#13244a'); sky.addColorStop(1, '#22365c');
    g.fillStyle = sky; g.fillRect(0, 0, L.width, L.height);
    for (let i = 0; i < 160; i++) {
      const a = Math.sin(i * 127.1) * 43758.5453, b = Math.sin(i * 311.7) * 24634.6345;
      g.globalAlpha = .25 + .6 * ((i % 7) / 7); g.fillStyle = '#eef4ff';
      g.beginPath(); g.arc((a - Math.floor(a)) * L.width, (b - Math.floor(b)) * L.height, .6 + (i % 5) * .3, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
    if (scene) {
      // the picture covers view tan [-.4, .4]; the glass has tan .1397 there, centred .0166 above the middle
      const side = r * .8 / .1397, x = cx - side / 2, y = cy - side / 2 + side * .0166 / .8, n = scene.naturalWidth;
      // edges stretched outwards, so no screen is wider or taller than the night
      g.drawImage(scene, 0, 0, n, 2, 0, 0, L.width, Math.max(0, y + 1));
      g.drawImage(scene, 0, n - 2, n, 2, 0, y + side - 1, L.width, Math.max(0, L.height - y - side + 1));
      g.drawImage(scene, 0, 0, 2, n, 0, y, Math.max(0, x + 1), side);
      g.drawImage(scene, n - 2, 0, 2, n, x + side - 1, y, Math.max(0, L.width - x - side + 1), side);
      g.drawImage(scene, x, y, side, side);
    } else {
      // base of dark wood, snow ground and a tree with lights
      const wood = g.createLinearGradient(cx - r, 0, cx + r, 0);
      wood.addColorStop(0, '#2a120b'); wood.addColorStop(.35, '#7a3b22'); wood.addColorStop(1, '#1f0d08');
      g.fillStyle = wood; g.beginPath(); g.moveTo(cx - r * .72, cy + r * .7); g.lineTo(cx + r * .72, cy + r * .7); g.lineTo(cx + r * .94, cy + r * 1.34); g.quadraticCurveTo(cx, cy + r * 1.56, cx - r * .94, cy + r * 1.34); g.fill();
      g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.clip();
      g.fillStyle = '#0b1736'; g.fillRect(cx - r, cy - r, r * 2, r * 2);
      g.fillStyle = '#cfdcf2'; g.beginPath(); g.ellipse(cx, cy + r * .92, r * 1.2, r * .55, 0, 0, 7); g.fill();
      for (let k = 0; k < 4; k++) {
        const top = cy - r * (.62 - k * .2), half = r * (.16 + k * .075);
        g.fillStyle = '#14392c'; g.beginPath(); g.moveTo(cx - r * .34, top); g.lineTo(cx - r * .34 + half, top + r * .32); g.lineTo(cx - r * .34 - half, top + r * .32); g.fill();
        for (let j = -1; j <= 1; j++) { g.fillStyle = ['#ffd27a', '#ff8a6a', '#fff1c4'][(k + j + 4) % 3]; g.beginPath(); g.arc(cx - r * .34 + j * half * .55, top + r * (.27 - (j ? 0 : .08)), r * .018, 0, 7); g.fill(); }
      }
      g.restore();
    }
    fireworks(g, L);
    const glass = g.createRadialGradient(cx - r * .35, cy - r * .4, r * .1, cx, cy, r);
    glass.addColorStop(0, 'rgba(255,255,255,0)'); glass.addColorStop(.8, 'rgba(170,200,255,.03)'); glass.addColorStop(1, 'rgba(200,222,255,.34)');
    g.fillStyle = glass; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
    g.strokeStyle = 'rgba(235,244,255,.75)'; g.lineWidth = Math.max(2, r * .022); g.lineCap = 'round';
    g.beginPath(); g.arc(cx, cy, r * .9, 3.5, 4.35); g.stroke();
    // the name in the village snow
    if (opts.name) {
      let size = r * .3;
      g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      do { g.font = `800 ${size}px "Commissioner Snow", sans-serif`; size -= 2; } while (g.measureText(opts.name).width > r * 1.45 && size > 10);
      g.fillStyle = '#7f93b8'; g.fillText(opts.name, cx, cy + r * .5 + 2);
      g.fillStyle = '#fff'; g.fillText(opts.name, cx, cy + r * .5);
    }
    if (words) {
      const s = setting(), k = L.text.w / s.w;
      // the snow behind the wish falls into shadow, so the words stand clear
      const midX = L.text.x + L.text.w / 2, midY = L.text.y + (s.top + s.bottom) / 2 * k, rad = Math.max(L.text.w * .62, (s.bottom - s.top) * k * .8);
      const dusk = g.createRadialGradient(midX, midY, 0, midX, midY, rad);
      dusk.addColorStop(0, 'rgba(9,18,42,.62)'); dusk.addColorStop(.65, 'rgba(9,18,42,.45)'); dusk.addColorStop(1, 'rgba(9,18,42,0)');
      g.fillStyle = dusk; g.fillRect(0, 0, L.width, L.height);
      g.save(); g.translate(L.text.x, L.text.y); g.scale(k, k);
      g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fbf6ee'; g.shadowColor = 'rgba(2,8,24,.85)'; g.shadowBlur = 8; g.shadowOffsetY = 2;
      for (const line of s.lines) { g.font = `${line.weight} ${line.size}px "Commissioner Snow", sans-serif`; g.fillText(line.text, line.x, line.y); }
      g.restore();
    }
  }
  function draw() {
    if (!l) return;
    canvas.width = Math.round(l.width * l.dpr); canvas.height = Math.round(l.height * l.dpr);
    const g = canvas.getContext('2d')!;
    g.setTransform(l.dpr, 0, 0, l.dpr, 0, 0);
    paint(g, l, ink);
  }
  return {
    shake() {}, release() {},
    layout(n) { l = n; draw(); },
    setWords() { draw(); },
    write(n) { ink = n > 0; draw(); },
    packed,
    on(ev: GlobeEvent, fn) { if (ev === 'settled') settled.push(fn); },
    snapshot(w, h, L) {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d')!; g.scale(w / L.width, h / L.height); paint(g, L, true);
      return c;
    },
    destroy() { img.onload = null; },
  };
}
