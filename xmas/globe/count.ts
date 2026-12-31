// The last seconds of the year: the flakes of the storm turn gold and gather into 5, 4, 3, 2, 1.
import { COUNT_FS, COUNT_VS } from './fire';
import { wordPoints } from './show';

type Prog = { p: WebGLProgram; u: (n: string) => WebGLUniformLocation | null };
export const FIRST = .95, BEAT = .94, ZERO = FIRST + 5 * BEAT; // seconds after the hand lets go; ZERO is midnight
const N = 900, SIZE = .40;

export function createCount(gl: WebGL2RenderingContext, prog: (vs: string, fs: string) => Prog) {
  const P = prog(COUNT_VS, COUNT_FS), vao = gl.createVertexArray()!, buf = gl.createBuffer()!;
  let s = 11; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const own = Array.from({ length: N }, rnd), rows: number[] = [];
  for (let i = 0; i < N; i++) { const a = rnd() * 6.283, y = rnd() * 1.3 - .62, r = Math.sqrt(rnd()) * Math.sqrt(.72 - y * y * .6); rows.push(Math.cos(a) * r, y, Math.sin(a) * r * .6, own[i]); } // the storm
  for (const digit of '54321') {
    const dots = wordPoints(digit, N, 760); // width -1..1, so the height differs from figure to figure: bring all to one height
    const tall = Math.max(...dots.map((d) => Math.abs(d.p[1]))) || 1;
    for (let i = 0; i < N; i++) { const [x, y] = dots[(i * 7919) % dots.length].p; rows.push((x / tall + (rnd() - .5) * .07) * SIZE, (y / tall + (rnd() - .5) * .07) * SIZE, (rnd() - .5) * .05, own[i]); }
  }
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(rows), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.bindVertexArray(null);
  return {
    /** t: seconds since the hand let go */
    draw(t: number, clock: number, proj: number[], px: number) {
      const since = t - ZERO; if (t < .1 || since > 2.2) return;
      const f = Math.max(0, (t - FIRST) / BEAT), i = Math.min(4, Math.floor(f)), turn = t < FIRST ? 0 : Math.min(1, (f - i) / .5);
      gl.useProgram(P.p); gl.uniform4f(P.u('uProj'), proj[0], proj[1], proj[2], proj[3]);
      gl.uniform4f(P.u('uGo'), since >= 0 ? 1 : turn, since, clock, px);
      gl.uniform2f(P.u('uFade'), Math.min(1, (t - .1) / .6), t < FIRST ? 1 : i === 0 ? Math.max(0, 1 - turn * 1.6) : 0);
      gl.enable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
      gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, i * N * 16); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 16, (i + 1) * N * 16);
      gl.drawArrays(gl.POINTS, 0, N); gl.bindVertexArray(null);
    },
  };
}
