// Panos in his Christmas sweater, cut into two layers of one and the same picture so that he can wave.
// Both images are 527 x 838 and share the frame of public/xmas/panos.webp (811 x 1290). The arm is drawn first and the
// body over it: the sleeve ends in a full round shoulder that turns behind the backpack strap, so no seam ever shows.
/** Centre of the round shoulder, as a fraction of the picture from its top left corner. */
export const PIVOT = { x: 0.74805, y: 0.46305 };
/** How far the arm is turned at the shoulder, bent at the elbow and at the wrist (radians, positive lifts the hand). */
export type Pose = [shoulder: number, elbow: number, wrist: number];
export const REST: Pose = [0, 0, 0];

const ease = (a: number, b: number, t: number) => { const x = Math.max(0, Math.min(1, (t - a) / (b - a))); return x * x * x * (x * (x * 6 - 15) + 10); };
const bump = (a: number, b: number, t: number) => (t > a && t < b ? Math.sin(((t - a) / (b - a)) * Math.PI) ** 2 : 0);
/** One wave, WAVE_LENGTH seconds long: a small wind-up, the arm rises, the forearm greets, the hand trails behind it. */
export const WAVE_LENGTH = 4.1;
export function wave(t: number): Pose {
  if (t <= 0 || t >= WAVE_LENGTH) return REST;
  const up = ease(.16, .92, t) * (1 - ease(2.95, 3.85, t));
  const bent = ease(.34, 1.1, t) * (1 - ease(2.8, 3.6, t));                 // the forearm follows the shoulder
  const swing = (at: number) => { const x = at - .95; return x > 0 ? Math.sin(x * Math.PI * 2 * 1.65) * ease(0, .3, x) * (1 - ease(1.45, 2.05, x)) : 0; };
  return [
    -.07 * bump(0, .42, t) + 1.86 * up + .07 * bump(.7, 1.25, t) + .05 * swing(t) - .05 * bump(3.55, 4.1, t),
    .34 * bent + .25 * swing(t - .04),
    .10 * bent + .20 * swing(t - .13),
  ];
}
/** The arm up with a sparkler for `long` seconds, swaying a little. */
export function cheer(t: number, long: number): Pose {
  if (t <= 0 || t >= long) return REST;
  const up = ease(0, 1.0, t) * (1 - ease(long - 1.1, long, t)), sway = Math.sin(t * 4.6) * (.55 + .45 * Math.sin(t * .83)) * up;
  return [-.07 * bump(0, .4, t) + 1.98 * up + .06 * sway, .30 * up + .15 * Math.sin(t * 4.6 - .35) * up, .08 * up + .12 * Math.sin(t * 4.6 - .8) * up];
}
/** Where the hand is, from the shoulder, in heights of the picture (x right, y up): the same bend as in SPRITE_VS. */
export function handAt([a, b, c]: Pose, far = .305): [number, number] {
  const st = (e0: number, e1: number, v: number) => { const x = Math.max(0, Math.min(1, (v - e0) / (e1 - e0))); return x * x * (3 - 2 * x); };
  let x = 0, y = 0; const h = far / 24;
  for (let i = 0; i < 24; i++) { const s = (i + .5) * h, r = a + b * st(.07, .21, s) + c * st(.215, .275, s), k = Math.cos(r), q = Math.sin(r); x += (.29 * k + .957 * q) * h; y += (.29 * q - .957 * k) * h; }
  return [x, y];
}
export const figureAt = (base: string) => ({ body: `${base}figure-body.webp`, arm: `${base}figure-arm.webp`, pivot: PIVOT });
