// Grow this name's crystal once, then unfold the stored twelfth into a whole flake: R coverage, G relief.
import { grow } from './weather';
import { raster, TW, TH, EXTENT } from './raster';

export const FLAKE = 512;

self.onmessage = (e: MessageEvent<string>) => {
  const data = raster(grow(e.data), (born) => (born <= 0 ? 0 : .5));
  const out = new Uint8Array(FLAKE * FLAKE * 4), S3 = Math.PI / 3;
  // fit the flake to the texture: find its reach
  let reach = 1;
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) if (data[(y * TW + x) * 4] > .3) reach = Math.max(reach, Math.hypot(x, y) * (EXTENT / TW));
  const ext = reach * 1.06, k = TW / EXTENT;
  const at = (x: number, y: number, c: number) => {
    const ix = Math.max(0, Math.min(TW - 2, Math.floor(x))), iy = Math.max(0, Math.min(TH - 2, Math.floor(y)));
    const fx = x - ix, fy = y - iy, p = (iy * TW + ix) * 4 + c;
    return (data[p] * (1 - fx) + data[p + 4] * fx) * (1 - fy) + (data[p + TW * 4] * (1 - fx) + data[p + TW * 4 + 4] * fx) * fy;
  };
  for (let j = 0; j < FLAKE; j++) for (let i = 0; i < FLAKE; i++) {
    const px = ((i + .5) / FLAKE * 2 - 1) * ext, py = (1 - (j + .5) / FLAKE * 2) * ext, r = Math.hypot(px, py);
    let a = (((Math.atan2(py, px) - Math.PI / 2) % S3) + S3) % S3;
    a = Math.min(a, S3 - a);
    const x = Math.cos(a) * r * k - .5, y = Math.sin(a) * r * k - .5, p = (j * FLAKE + i) * 4;
    if (x < TW - 1 && y < TH - 1) { out[p] = Math.min(255, at(x, y, 0) * 255); out[p + 1] = Math.min(255, at(x, y, 1) * 255); }
    out[p + 3] = 255;
  }
  (self as unknown as Worker).postMessage(out, [out.buffer]);
};
