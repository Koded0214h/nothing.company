/**
 * Sculpts the visitor: `node tools/figure.ts`. A long coat seen from behind,
 * modelled as a distance field and meshed with surface nets.
 */
import { writeFileSync } from "node:fs";

type P = [number, number, number];
const len = Math.hypot;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ss = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const capsule = ([x, y, z]: P, a: P, b: P, ra: number, rb: number) => {
  const [px, py, pz] = [x - a[0], y - a[1], z - a[2]];
  const [bx, by, bz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz));
  return len(px - bx * t, py - by * t, pz - bz * t) - mix(ra, rb, t);
};
const ellipsoid = ([x, y, z]: P, c: P, r: P) => {
  const [px, py, pz] = [x - c[0], y - c[1], z - c[2]];
  const k0 = len(px / r[0], py / r[1], pz / r[2]);
  const k1 = len(px / r[0] ** 2, py / r[1] ** 2, pz / r[2] ** 2);
  return k1 < 1e-6 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
};

/** Faces -Z. Feet at zero, 1.8 m tall. */
function coat(p: P) {
  const [x, y, z] = p;
  const sx = Math.abs(x);
  // Body profile: shoulders, waist, then a skirt that falls and flares.
  const rx = y > 1.12 ? mix(0.168, 0.212, ss(1.12, 1.38, y)) * mix(1, 0.4, ss(1.4, 1.56, y)) : mix(0.262, 0.168, ss(0.36, 1.12, y));
  const rz = y > 1.12 ? mix(0.118, 0.138, ss(1.12, 1.34, y)) * mix(1, 0.6, ss(1.42, 1.56, y)) : mix(0.205, 0.118, ss(0.36, 1.12, y));
  const a = Math.atan2(z / rz, x / rx);
  const low = ss(1.15, 0.4, y);
  const folds = (Math.sin(a * 9 + y * 1.5 + Math.sin(a * 2) * 1.4) * 0.011 + Math.sin(a * 17 - y * 3) * 0.004) * low;
  const crease = Math.sin(y * 34 + x * 13 + Math.sin(z * 21) * 1.3) * 0.0022 * ss(0.75, 1.2, y);
  const r = len(x / rx, z / rz);
  let d = (r - 1) * Math.min(rx, rz) - folds - crease;
  // Back vent.
  d = Math.max(d, -Math.max(Math.abs(x + (0.8 - y) * 0.02) - 0.005, y - 0.84, 0.05 - z));
  d = Math.max(d, 0.36 + Math.sin(a * 3) * 0.006 - y, y - 1.54);
  d = smin(d, capsule([sx, y, z], [0.02, 1.47, 0.005], [0.178, 1.405, 0.005], 0.062, 0.067), 0.07);
  // Sleeves, hands in pockets.
  const wrinkle = Math.sin(y * 48 + z * 22 + x * 5) * 0.0028;
  let arm = capsule([sx, y, z], [0.196, 1.39, 0.006], [0.252, 1.11, 0.028], 0.066, 0.053);
  arm = smin(arm, capsule([sx, y, z], [0.252, 1.11, 0.028], [0.214, 0.9, -0.075], 0.053, 0.05), 0.04);
  d = smin(d, arm - wrinkle, 0.03);
  // Collar, turned up.
  const c = len(x / 1.0, (z + 0.004) / 1.06);
  const lip = 1.6 + 0.022 * clamp(z * 12, -1, 1);
  d = smin(d, Math.max(Math.abs(c - mix(0.083, 0.099, ss(1.48, 1.62, y))) - 0.0085, y - lip, 1.46 - y), 0.016);
  return d;
}
const head = (p: P) => {
  let d = ellipsoid(p, [0, 1.7, 0.004], [0.073, 0.1, 0.092]);
  d = smin(d, ellipsoid(p, [0, 1.645, -0.034], [0.05, 0.062, 0.058]), 0.05);
  d = smin(d, capsule(p, [0, 1.5, 0.018], [0, 1.64, 0.014], 0.054, 0.05), 0.03);
  return smin(d, ellipsoid([Math.abs(p[0]), p[1], p[2]], [0.077, 1.685, 0.01], [0.011, 0.028, 0.018]), 0.008);
};
const hair = (p: P) => {
  const strands = Math.sin(p[0] * 260 + Math.sin(p[1] * 60) * 2) * 0.0011 + Math.sin(p[0] * 95 + p[1] * 40) * 0.0012;
  const d = ellipsoid(p, [0, 1.713, 0.012], [0.083, 0.106, 0.101]) - strands;
  return Math.max(d, 1.655 - p[1] + (p[2] < 0 ? -p[2] * 1.15 : 0) - 0.025 * ss(0.02, 0.09, p[2]));
};
/** One leg, hip at the origin. */
const trouser = (p: P) => capsule(p, [0, -0.4, 0], [0, -0.86, 0.006], 0.082, 0.066) - Math.sin(p[1] * 42 + p[0] * 20) * 0.0025;
const shoe = (p: P) => {
  let d = capsule(p, [0, -0.895, 0.03], [0, -0.905, -0.135], 0.042, 0.036);
  d = smin(d, capsule(p, [0, -0.84, 0.028], [0, -0.89, 0.028], 0.04, 0.042), 0.03);
  return Math.max(d, -0.94 - p[1]);
};

/** Naive surface nets: smooth, even and watertight. */
function mesh(f: (p: P) => number, min: P, max: P, step: number) {
  const n = min.map((v, i) => Math.ceil((max[i] - v) / step) + 1);
  const at = (i: number, j: number, k: number) => i + n[0] * (j + n[1] * k);
  const v = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++)
    v[at(i, j, k)] = f([min[0] + i * step, min[1] + j * step, min[2] + k * step]);
  const id = new Int32Array(v.length).fill(-1);
  const pos: number[] = [];
  const nor: number[] = [];
  const index: number[] = [];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const s = [0, 0, 0];
    let c = 0;
    for (let a = 0; a < 3; a++) for (let m = 0; m < 4; m++) {
      const o = [0, 0, 0];
      o[(a + 1) % 3] = m & 1;
      o[(a + 2) % 3] = m >> 1;
      const p0 = v[at(i + o[0], j + o[1], k + o[2])];
      const q = [...o];
      q[a] = 1;
      const p1 = v[at(i + q[0], j + q[1], k + q[2])];
      if (p0 < 0 === p1 < 0) continue;
      o[a] = p0 / (p0 - p1);
      for (let x = 0; x < 3; x++) s[x] += o[x];
      c++;
    }
    if (!c) continue;
    const p: P = [min[0] + (i + s[0] / c) * step, min[1] + (j + s[1] / c) * step, min[2] + (k + s[2] / c) * step];
    id[at(i, j, k)] = pos.length / 3;
    pos.push(...p);
    const e = step * 0.5;
    const g = [0, 1, 2].map((a) => {
      const hi: P = [...p];
      const lo: P = [...p];
      hi[a] += e;
      lo[a] -= e;
      return f(hi) - f(lo);
    });
    const l = len(...g) || 1;
    nor.push(g[0] / l, g[1] / l, g[2] / l);
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++)
    for (let a = 0; a < 3; a++) {
      const o = [i, j, k];
      const inside = v[at(i, j, k)] < 0;
      o[a]++;
      if (inside === v[at(o[0], o[1], o[2])] < 0) continue;
      const u = [0, 0, 0];
      const w = [0, 0, 0];
      u[(a + 1) % 3] = 1;
      w[(a + 2) % 3] = 1;
      const q = [id[at(i, j, k)], id[at(i - u[0], j - u[1], k - u[2])], id[at(i - u[0] - w[0], j - u[1] - w[1], k - u[2] - w[2])], id[at(i - w[0], j - w[1], k - w[2])]];
      index.push(...(inside ? [q[0], q[1], q[2], q[0], q[2], q[3]] : [q[0], q[2], q[1], q[0], q[3], q[2]]));
    }
  return { pos, nor, index };
}

const parts = [
  mesh(coat, [-0.36, 0.3, -0.3], [0.36, 1.68, 0.3], 0.0095),
  mesh(head, [-0.12, 1.48, -0.13], [0.12, 1.84, 0.13], 0.0075),
  mesh(hair, [-0.12, 1.58, -0.13], [0.12, 1.86, 0.14], 0.006),
  mesh(trouser, [-0.12, -0.96, -0.12], [0.12, -0.28, 0.12], 0.0125),
  mesh(shoe, [-0.08, -0.98, -0.2], [0.08, -0.77, 0.1], 0.0085),
];
// Header of counts, then per part: positions (int16, 0.1 mm), normals (int8), indices.
const chunks: Buffer[] = [Buffer.from(new Uint32Array(parts.flatMap((p) => [p.pos.length / 3, p.index.length])).buffer)];
for (const p of parts) {
  chunks.push(Buffer.from(Int16Array.from(p.pos, (v) => Math.round(v * 10000)).buffer));
  const nn = new Int8Array((p.nor.length / 3) * 4);
  for (let i = 0; i < p.nor.length / 3; i++) for (let c = 0; c < 3; c++) nn[i * 4 + c] = Math.round(p.nor[i * 3 + c] * 127);
  chunks.push(Buffer.from(nn.buffer));
  chunks.push(Buffer.from(Uint32Array.from(p.index).buffer));
}
// Keep every section aligned to four bytes.
const file = Buffer.concat(chunks.map((c) => (c.length % 4 ? Buffer.concat([c, Buffer.alloc(4 - (c.length % 4))]) : c)));
writeFileSync(new URL("../public/film/figure.bin", import.meta.url), file);
console.log(parts.map((p) => p.index.length / 3).join(" + "), "triangles,", (file.length / 1e6).toFixed(1), "MB");
