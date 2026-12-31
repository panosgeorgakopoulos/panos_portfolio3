// The greeting engraved in gold on the plinth. The camera never moves, so the card can letter the plate itself:
// the band is projected with the same eye and target as the rendered scene (PLAN.md, plates.json "greeting").

const EYE = [0, .55, 7.2], AIM = [0, -.12, 0];
const RADIUS = .915, MID = -1.01, TALL = .126, HALF = .5;
const GLASS = .1397; // view tan of the glass radius

/** Screen offset of a point from the glass centre, in glass radii. */
function project(x: number, y: number, z: number): [number, number] {
  const fy = AIM[1] - EYE[1], fz = AIM[2] - EYE[2], n = Math.hypot(fy, fz);
  const at = (px: number, py: number, pz: number) => {
    const vy = py - EYE[1], vz = pz - EYE[2], depth = (vy * fy + vz * fz) / n;
    return [px / depth, (vy * -fz + vz * fy) / n / depth];
  };
  const p = at(x, y, z), c = at(0, 0, 0);
  return [(p[0] - c[0]) / GLASS, -(p[1] - c[1]) / GLASS];
}

export type Plate = { x: number; y: number; w: number; h: number; font: number; sag: number };

const probe = document.createElement('canvas').getContext('2d')!;
const face = (size: number) => `650 ${size}px "Commissioner Snow", sans-serif`;

/** Where the lettering goes for a globe of this size, or null where it would be too small to read. */
export function platePlace(cx: number, cy: number, r: number, text: string, least = 13): Plate | null {
  const front = project(0, MID, RADIUS), side = project(RADIUS * Math.sin(HALF), MID, RADIUS * Math.cos(HALF));
  const w = side[0] * 2 * r, sag = (front[1] - side[1]) * r;
  probe.font = face(100);
  const tall = TALL * 1.08 * r;
  const font = Math.min(tall * .72, (w * .94) / (probe.measureText(text).width / 100));
  if (font < least) return null;
  const h = tall + Math.abs(sag) + 4;
  return { x: cx - w / 2, y: cy + front[1] * r - Math.max(sag, 0) - tall / 2 - 2, w, h, font, sag };
}

export function paintPlate(g: CanvasRenderingContext2D, p: Plate, text: string, scale: number) {
  const flat = document.createElement('canvas');
  flat.width = Math.ceil(p.w * scale); flat.height = Math.ceil(p.h * scale);
  const f = flat.getContext('2d')!;
  f.scale(scale, scale); f.font = face(p.font); f.textAlign = 'center'; f.textBaseline = 'middle';
  const y = (p.h - p.sag) / 2 + p.font * .04;
  f.fillStyle = 'rgba(2,6,12,.92)'; f.fillText(text, p.w / 2, y - 1);
  f.fillStyle = 'rgba(255,240,200,.3)'; f.fillText(text, p.w / 2, y + .8);
  const gold = f.createLinearGradient(0, y - p.font / 2, 0, y + p.font / 2);
  gold.addColorStop(0, '#fff0c4'); gold.addColorStop(.55, '#f0c978'); gold.addColorStop(1, '#d6a44f');
  f.fillStyle = gold; f.fillText(text, p.w / 2, y);
  // wrapped round the drum: each narrow strip drops by the curve of the band
  const step = 2;
  for (let x = 0; x < flat.width; x += step) {
    const u = (x + step / 2) / flat.width * 2 - 1;
    g.drawImage(flat, x, 0, step, flat.height, p.x + x / scale, p.y + p.sag * (1 - u * u), step / scale, flat.height / scale);
  }
}
