import { FLAKE } from './crystal/star.worker';
export const FLAKE_SIZE = 512 satisfies typeof FLAKE;

/** This name's own snow crystal, as RGBA pixels. */
export function growStar(name: string): Promise<Uint8Array> {
  return new Promise((ok, fail) => {
    const w = new Worker(new URL('./crystal/star.worker.ts', import.meta.url), { type: 'module' });
    const late = setTimeout(() => { fail(new Error('slow')); w.terminate(); }, 12000);
    w.onmessage = (e) => { clearTimeout(late); ok(e.data); w.terminate(); };
    w.onerror = (e) => { clearTimeout(late); fail(e); w.terminate(); };
    w.postMessage(name);
  });
}
