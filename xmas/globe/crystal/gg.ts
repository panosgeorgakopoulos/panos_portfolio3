// Gravner–Griffeath (2008) snow-crystal automaton on the 1/12 wedge of a hex grid.
export type Air = { rho: number; beta: number; alpha: number; theta: number; kappa: number; mu: number; gamma: number };

export class Crystal {
  readonly R: number; readonly n: number;
  readonly nb: Int32Array; readonly rad: Int16Array;
  readonly a: Uint8Array; readonly b: Float64Array; readonly c: Float64Array;
  d: Float64Array; private d2: Float64Array;
  readonly k: Uint8Array;          // attached neighbour count
  readonly born: Int32Array;       // step at which a cell froze
  step = 0; radius = 0;
  private rho = 0;
  private edge: number[] = [];     // boundary cells

  constructor(R: number) {
    this.R = R;
    const id = (i: number, j: number) => {
      const x = Math.abs(i), y = Math.abs(j), z = Math.abs(i + j);
      const hi = Math.max(x, y, z), lo = Math.min(x, y, z), mid = x + y + z - hi - lo;
      return hi > R ? -1 : Crystal.index(mid, lo);
    };
    let n = 0;
    for (let i = 0; i <= R; i++) for (let j = 0; j <= Math.min(i, R - i); j++) n++;
    this.n = n;
    this.nb = new Int32Array(6 * n); this.rad = new Int16Array(n);
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]];
    for (let i = 0; i <= R; i++) for (let j = 0; j <= Math.min(i, R - i); j++) {
      const x = Crystal.index(i, j);
      this.rad[x] = i + j;
      dirs.forEach(([di, dj], t) => { const y = id(i + di, j + dj); this.nb[6 * x + t] = y < 0 ? x : y; });
    }
    this.a = new Uint8Array(n); this.b = new Float64Array(n); this.c = new Float64Array(n);
    this.d = new Float64Array(n); this.d2 = new Float64Array(n);
    this.k = new Uint8Array(n); this.born = new Int32Array(n).fill(-1);
  }
  // rows i = 0.. hold j = 0..min(i, R-i); ordering by (i+j) keeps the index independent of R
  static index(i: number, j: number) { const s = i + j; const before = Math.floor((s + 1) / 2) * Math.floor((s + 2) / 2); return before + j; }

  seed(air: Air) {
    this.rho = air.rho; this.d.fill(air.rho); this.attach(0); this.c[0] = 1; this.d[0] = 0;
  }
  /** The weather changes: rescale the vapour still in the air. */
  setAir(air: Air) {
    const f = air.rho / this.rho; this.rho = air.rho;
    for (let x = 0; x < this.n; x++) if (!this.a[x]) this.d[x] *= f;
  }
  private attach(x: number) {
    this.a[x] = 1; this.born[x] = this.step; this.d[x] = 0; this.d2[x] = 0;
    if (this.rad[x] > this.radius) this.radius = this.rad[x];
    // recount neighbours (wedge folding makes a cell appear several times)
    for (let t = 0; t < 6; t++) {
      const y = this.nb[6 * x + t];
      if (this.a[y]) continue;
      let k = 0; for (let u = 0; u < 6; u++) k += this.a[this.nb[6 * y + u]];
      if (!this.k[y]) this.edge.push(y);
      this.k[y] = k;
    }
  }
  run(steps: number, air: Air) {
    const { nb, a, b, c, k, rad, R } = this;
    const { beta, alpha, theta, kappa, mu, gamma } = air;
    const fresh: number[] = [];
    for (let s = 0; s < steps; s++) {
      this.step++;
      const d = this.d, e = this.d2;
      const lim = Math.min(R, this.radius + 28);
      const s0 = lim - 1, inner = Math.floor((s0 + 1) / 2) * Math.floor((s0 + 2) / 2);
      for (let x = 0, p = 0; x < inner; x++, p += 6) {
        if (a[x]) continue;
        const v = d[x];
        let y = nb[p], sum = v + (a[y] ? v : d[y]);
        y = nb[p + 1]; sum += a[y] ? v : d[y];
        y = nb[p + 2]; sum += a[y] ? v : d[y];
        y = nb[p + 3]; sum += a[y] ? v : d[y];
        y = nb[p + 4]; sum += a[y] ? v : d[y];
        y = nb[p + 5]; sum += a[y] ? v : d[y];
        e[x] = sum / 7;
      }
      for (let x = inner; x < d.length && rad[x] <= lim; x++) e[x] = this.rho; // far field
      for (let x = e.length - 1; x >= 0 && rad[x] > lim; x--) e[x] = d[x];
      this.d = e; this.d2 = d;
      const edge = this.edge;
      fresh.length = 0;
      for (let m = 0; m < edge.length; m++) {
        const x = edge[m];
        const v = e[x];
        b[x] += (1 - kappa) * v; c[x] += kappa * v; e[x] = 0;
        const n = k[x];
        if (n >= 4) fresh.push(x);
        else if (n === 3) {
          if (b[x] >= 1) fresh.push(x);
          else if (b[x] >= alpha) {
            let sum = e[x]; for (let t = 0; t < 6; t++) sum += e[nb[6 * x + t]];
            if (sum < theta) fresh.push(x);
          }
        } else if (b[x] >= beta) fresh.push(x);
      }
      if (fresh.length) {
        for (const x of fresh) { c[x] += b[x]; b[x] = 0; this.attach(x); }
        this.edge = this.edge.filter((x) => !a[x]);
      }
      const now = this.edge;
      for (let m = 0; m < now.length; m++) {
        const x = now[m];
        const mb = mu * b[x], gc = gamma * c[x];
        e[x] += mb + gc; b[x] -= mb; c[x] -= gc;
      }
    }
  }
}
