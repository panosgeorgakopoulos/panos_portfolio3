// The flakes in the liquid: positions live on the GPU and are stepped by transform feedback.
export const FLAKES = 9000, AMBIENT = 110;

export function createFlakes(gl: WebGL2RenderingContext, sim: WebGLProgram) {
  const init = new Float32Array(FLAKES * 8);
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < FLAKES; i++) {
    let x = 0, y = 0, z = 0;
    if (i < AMBIENT) do { x = rnd() * 1.8 - .9; y = rnd() * 1.3 - .4; z = rnd() * 1.8 - .9; } while (x * x + y * y + z * z > .85);
    else { const r = Math.sqrt(rnd()) * .72, a = rnd() * 6.283; x = r * Math.cos(a); z = r * Math.sin(a); y = -.42; }
    init.set([x, y, z, rnd(), 0, 0, 0, i < AMBIENT ? 0 : 99], i * 8);
  }
  const buf = [0, 1].map(() => { const b = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, init, gl.DYNAMIC_COPY); return b; });
  const vao = (b: WebGLBuffer, divisor: number) => {
    const v = gl.createVertexArray()!;
    gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    for (let k = 0; k < 2; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 4, gl.FLOAT, false, 32, k * 16); gl.vertexAttribDivisor(k, divisor); }
    gl.bindVertexArray(null);
    return v;
  };
  const step = buf.map((b) => vao(b, 0)), draw = buf.map((b) => vao(b, 1));
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  const tf = gl.createTransformFeedback()!;
  let cur = 0;
  return {
    step() {
      gl.useProgram(sim);
      gl.bindVertexArray(step[cur]);
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, tf);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, buf[1 - cur]);
      gl.enable(gl.RASTERIZER_DISCARD);
      gl.beginTransformFeedback(gl.POINTS);
      gl.drawArrays(gl.POINTS, 0, FLAKES);
      gl.endTransformFeedback();
      gl.disable(gl.RASTERIZER_DISCARD);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
      cur = 1 - cur;
    },
    draw(count: number) {
      gl.bindVertexArray(draw[cur]);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      gl.bindVertexArray(null);
    },
  };
}
