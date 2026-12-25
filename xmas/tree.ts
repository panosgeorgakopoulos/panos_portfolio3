import * as THREE from 'three';
import type { NetNode } from '../lib/net';

// The hero network as a Christmas tree: skills are the lowest branches, roles sit under the star,
// so every signal climbs the tree. Needles and lights are plain points, cheap on phones.

const TOP = 2.6, BASE = -2.3, WIDE = 2.25;
const RING = [{ y: -1.95, r: 2.2 }, { y: -0.75, r: 1.68 }, { y: 0.5, r: 1.12 }, { y: 1.45, r: 0.66 }];
export const TREE_BOX = { hw: 2.75, hh: 3.45, floor: BASE - 0.62 };
export const BAUBLE = ['#ff5c5c', '#ffc857', '#8fd8ff', '#c6f432'].map(c => new THREE.Color(c));

export function treePos(n: NetNode, count: number, out: THREE.Vector3) {
  const { y, r } = RING[n.layer];
  const a = (n.index / count) * Math.PI * 2 + n.layer * 0.55;
  // Roles climb in a spiral and capabilities alternate in height, so their long labels never share a line.
  out.set(Math.sin(a) * r, y + (n.layer === 3 ? (n.index - 1) * 0.36 : n.layer === 2 ? (n.index % 2 ? 0.17 : -0.17) : 0), Math.cos(a) * r);
}
export function treeRail(l: number, u: number) {
  const { y, r } = RING[l], a = (u / 1.12) * Math.PI;
  return new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r);
}

export function drawBauble(c: CanvasRenderingContext2D, s: number) {
  const g = c.createRadialGradient(s * 0.36, s * 0.32, s * 0.03, s / 2, s / 2, s * 0.44);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, '#d8d8d8'); g.addColorStop(1, '#6a6a6a');
  c.fillStyle = g; c.beginPath(); c.arc(s / 2, s / 2, s * 0.42, 0, Math.PI * 2); c.fill();
}

export function growTree(parent: THREE.Group, glow: THREE.Texture, small: boolean) {
  const tree = new THREE.Group();
  parent.add(tree);
  const points = (n: number, size: number, at: (i: number, p: THREE.Vector3, c: THREE.Color) => void, order: number, add: boolean) => {
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), p = new THREE.Vector3(), c = new THREE.Color();
    for (let i = 0; i < n; i++) { at(i, p, c); p.toArray(pos, i * 3); c.toArray(col, i * 3); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({ map: glow, size, vertexColors: true, transparent: true, depthTest: false, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
    const m = new THREE.Points(geo, mat);
    m.renderOrder = order; m.frustumCulled = false;
    tree.add(m);
    return { geo, mat, col };
  };

  const TIERS = 5;
  const needles = points(small ? 3600 : 7000, 0.13, (_, p, c) => {
    const k = Math.sqrt(Math.random());                          // 0 at the top, denser towards the base
    const tier = (k * TIERS) % 1;
    const edge = WIDE * (0.05 + k * 0.95) * (0.68 + 0.38 * tier); // each tier flares out, then steps back in
    const a = Math.random() * Math.PI * 2, r = edge * (0.55 + 0.45 * Math.sqrt(Math.random()));
    p.set(Math.sin(a) * r, TOP - k * (TOP - BASE) - (r / WIDE) * 0.16, Math.cos(a) * r);
    // Snow settles on the lip of each tier.
    if (tier > 0.86 && Math.random() < 0.4) c.set('#dfeaf2'); else c.setHSL(0.37 + Math.random() * 0.05, 0.6, 0.15 + tier * 0.16 + Math.random() * 0.08);
  }, 0, false);
  const trunk = points(180, 0.1, (_, p, c) => {
    const a = Math.random() * Math.PI * 2;
    p.set(Math.sin(a) * 0.2, BASE - Math.random() * 0.6, Math.cos(a) * 0.2); c.set('#5c4030');
  }, 0, false);
  const COUNT = small ? 90 : 150;
  const base = Array.from({ length: COUNT }, (_, i) => BAUBLE[i % 4]);
  const lights = points(COUNT, 0.2, (i, p, c) => {
    const k = 0.05 + 0.93 * Math.sqrt(i / COUNT), a = k * Math.PI * 13, r = WIDE * k * 0.98;
    p.set(Math.sin(a) * r, TOP - k * (TOP - BASE), Math.cos(a) * r); c.copy(base[i]);
  }, 1, true);

  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const x = cv.getContext('2d')!;
  x.translate(64, 66); x.fillStyle = '#fff'; x.beginPath();
  for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, r = i % 2 ? 24 : 58; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  x.closePath(); x.fill();
  const starTex = new THREE.CanvasTexture(cv);
  const star = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, color: BAUBLE[3], transparent: true, depthTest: false }));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: BAUBLE[3], transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
  star.position.y = halo.position.y = TOP + 0.22;
  star.renderOrder = 6; halo.renderOrder = 5;
  tree.add(halo, star);

  return {
    update(t: number, intro: number, passing: boolean) {
      tree.scale.setScalar(0.6 + 0.4 * intro);
      needles.mat.opacity = trunk.mat.opacity = 0.9 * intro;
      for (let i = 0; i < COUNT; i++) {
        const b = intro * (0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * (passing ? 7 : 1.7) + i * 2.4), 2)), c = base[i];
        lights.col[i * 3] = c.r * b; lights.col[i * 3 + 1] = c.g * b; lights.col[i * 3 + 2] = c.b * b;
      }
      lights.geo.attributes.color.needsUpdate = true;
      star.scale.setScalar(0.62 * intro);
      halo.scale.setScalar((passing ? 2.6 : 1.8) + Math.sin(t * 1.6) * 0.15);
      halo.material.opacity = 0.5 * intro;
    },
    dispose() {
      [needles, trunk, lights].forEach(o => { o.geo.dispose(); o.mat.dispose(); });
      star.material.dispose(); halo.material.dispose(); starTex.dispose();
    },
  };
}
