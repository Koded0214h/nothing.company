/**
 * Sculpts everything organic: `node tools/sculpt.ts`. Shapes are distance
 * fields, meshed with surface nets. Writes the traveller and the colossi.
 */
import { writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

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

const box = ([x, y, z]: P, [hx, hy, hz]: P) => {
  const [a, b, c] = [Math.abs(x) - hx, Math.abs(y) - hy, Math.abs(z) - hz];
  return len(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0);
};
const turnY = ([x, y, z]: P, a: number): P => [x * Math.cos(a) - z * Math.sin(a), y, x * Math.sin(a) + z * Math.cos(a)];
const turnX = ([x, y, z]: P, a: number): P => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];

/* ---- The traveller. Faces -Z, feet at zero, 1.78 m tall. ---- */

/** What the cloak hides: tunic, belt and neck. */
function body(p: P) {
  const [x, y, z] = p;
  const sx = Math.abs(x);
  let d = ellipsoid(p, [0, 1.26, 0.0], [0.168, 0.25, 0.112]);
  d = smin(d, ellipsoid(p, [0, 0.98, 0.0], [0.158, 0.16, 0.115]), 0.12);
  d = smin(d, capsule([sx, y, z], [0.02, 1.42, 0], [0.165, 1.39, 0], 0.058, 0.06), 0.07);
  d = smin(d, capsule(p, [0, 1.42, 0], [0, 1.6, -0.01], 0.055, 0.052), 0.04);
  return smin(d, ellipsoid(p, [0, 1.66, -0.012], [0.078, 0.108, 0.095]), 0.03);
}
/** Arm segments hang from their joint. */
const upperArm = (p: P) => capsule(p, [0, 0, 0], [0, -0.28, 0], 0.056, 0.046) ;
function foreArm(p: P) {
  let d = capsule(p, [0, 0, 0], [0, -0.2, 0], 0.048, 0.04) ;
  d = smin(d, capsule(p, [0, -0.2, 0], [0, -0.265, 0], 0.029, 0.026), 0.012);
  // A gloved fist, curled around a handle running front to back.
  d = smin(d, ellipsoid(p, [0, -0.3, 0], [0.036, 0.045, 0.046]), 0.02);
  for (let i = 0; i < 4; i++) d = smin(d, capsule(p, [0.022, -0.318, -0.033 + i * 0.022], [-0.012, -0.342, -0.033 + i * 0.022], 0.0125, 0.0115), 0.006);
  return d;
}
const thigh = (p: P) => capsule(p, [0, 0, 0], [0, -0.44, 0], 0.088, 0.062);
function shin(p: P) {
  let d = capsule(p, [0, 0, 0], [0, -0.12, 0.004], 0.062, 0.066);
  const wrap = Math.sin(p[1] * 130 + p[0] * 22 + p[2] * 9) * 0.0012;
  d = smin(d, capsule(p, [0, -0.1, 0.006], [0, -0.36, 0.008], 0.066, 0.05) - wrap, 0.02);
  // Boot.
  d = smin(d, capsule(p, [0, -0.39, 0.012], [0, -0.43, -0.125], 0.048, 0.04), 0.03);
  d = smin(d, ellipsoid(p, [0, -0.428, 0.02], [0.044, 0.04, 0.05]), 0.02);
  return Math.max(d, -0.468 - p[1]);
}

/* ---- The colossi: robed, hands folded, heads bowed. Same scale, enlarged later. ---- */

function saint(p: P) {
  const [x, y, z] = p;
  const sx = Math.abs(x);
  const a = Math.atan2(z, x);
  const low = ss(1.2, 0.2, y);
  const rx = y > 1.15 ? mix(0.2, 0.225, ss(1.15, 1.36, y)) * mix(1, 0.3, ss(1.39, 1.53, y)) : mix(0.3, 0.2, ss(0, 1.15, y));
  const rz = y > 1.15 ? mix(0.145, 0.15, ss(1.15, 1.3, y)) * mix(1, 0.45, ss(1.39, 1.53, y)) : mix(0.24, 0.145, ss(0, 1.15, y));
  const deep = Math.pow(0.5 + 0.5 * Math.sin(a * 13 + Math.sin(y * 2.2 + a * 2) * 0.7), 1.7);
  const folds = deep * 0.032 * low + Math.sin(a * 6 + y * 4) * 0.006;
  let d = (len(x / rx, z / rz) - 1) * Math.min(rx, rz) - folds + 0.014 * low;
  d = Math.max(d, -y, y - 1.53);
  // Sleeves meet at the waist and fall open.
  const sag = Math.sin(y * 30 + x * 18) * 0.004;
  let arm = capsule([sx, y, z], [0.2, 1.36, 0], [0.265, 1.08, -0.06], 0.072, 0.07);
  arm = smin(arm, capsule([sx, y, z], [0.265, 1.08, -0.06], [0.05, 1.03, -0.22], 0.075, 0.062), 0.05);
  arm = smin(arm, capsule([sx, y, z], [0.17, 1.0, -0.15], [0.12, 0.82, -0.17], 0.06, 0.022), 0.08);
  d = smin(d, arm - sag, 0.035);
  d = smin(d, ellipsoid(p, [0, 1.045, -0.262], [0.062, 0.042, 0.038]), 0.025);
  // Bowed head under a veil.
  const q = turnX([x, y - 1.5, z + 0.02], -0.34);
  let head = ellipsoid(q, [0, 0.16, 0], [0.078, 0.112, 0.094]);
  head = smin(head, ellipsoid(q, [0, 0.09, -0.04], [0.045, 0.05, 0.045]), 0.05);
  head = smin(head, ellipsoid(q, [0, 0.15, -0.085], [0.02, 0.05, 0.022]), 0.03);
  let veil = smin(ellipsoid(q, [0, 0.175, 0.018], [0.105, 0.136, 0.118]), capsule(p, [0, 1.6, 0.06], [0, 1.36, 0.08], 0.1, 0.15), 0.08);
  veil -= Math.sin(Math.atan2(q[2] - 0.02, q[0]) * 14) * 0.004 * ss(0.26, 0.05, q[1]);
  veil = Math.max(veil, -ellipsoid(q, [0, 0.12, -0.13], [0.077, 0.15, 0.115]));
  return Math.min(smin(d, capsule(p, [0, 1.45, -0.005], [0, 1.6, -0.03], 0.055, 0.052), 0.04), smin(head, veil, 0.008));
}
/** Old stone: soft wear, and chips along whatever sticks out. */
function wear([x, y, z]: P) {
  const n = (f: number, o: number) => Math.sin(x * f + o + Math.sin(y * f * 0.7 + o * 2) * 1.7) * Math.sin(y * f * 1.1 + o * 3 + Math.sin(z * f * 0.8) * 1.5) * Math.sin(z * f * 0.9 + o * 5 + x * f * 0.3);
  return n(9, 1) * 0.005 + n(23, 2) * 0.0025 + Math.pow(Math.max(0, n(15, 4)), 3) * 0.03;
}
/** What the company took from each of them. */
const taken: Record<string, (p: P) => number> = {
  mind: (p) => box(turnY(turnX([p[0] - 0.07, p[1] - 1.69, p[2] + 0.06], 0.3), 0.5), [0.13, 0.13, 0.13]),
  heart: (p) => box(turnY([p[0], p[1] - 1.25, p[2]], 0), [0.1, 0.1, 0.5]),
  middle: (p) => Math.abs(p[1] - 0.86 - p[0] * 0.12) - 0.085,
};

/** Naive surface nets: smooth, even and watertight. */
function mesh(name: string, f: (p: P) => number, min: P, max: P, step: number, occlude = 0) {
  const n = min.map((v, i) => Math.ceil((max[i] - v) / step) + 1);
  const at = (i: number, j: number, k: number) => i + n[0] * (j + n[1] * k);
  const v = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++)
    v[at(i, j, k)] = f([min[0] + i * step, min[1] + j * step, min[2] + k * step]);
  const id = new Int32Array(v.length).fill(-1);
  const pos: number[] = [];
  const nor: number[] = [];
  const ao: number[] = [];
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
    // How enclosed this spot is: compare the distance field with open air along the normal.
    let shut = 0;
    if (occlude) for (let t = 1; t <= 5; t++) {
      const r = (occlude * t) / 5;
      shut += Math.max(0, r - f([p[0] + (g[0] / l) * r, p[1] + (g[1] / l) * r, p[2] + (g[2] / l) * r])) / r / 5;
    }
    ao.push(1 - Math.min(1, shut * 1.15));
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
  return { name, pos, nor, ao, index };
}


type Part = ReturnType<typeof mesh>;
/** A JSON header, then per part: positions (int16, 0.1 mm), normals with occlusion (int8 x 4), indices (uint16). */
function write(file: string, parts: Part[]) {
  const pad = (b: Buffer) => (b.length % 4 ? Buffer.concat([b, Buffer.alloc(4 - (b.length % 4))]) : b);
  const head = Buffer.from(JSON.stringify(parts.map((p) => [p.name, p.pos.length / 3, p.index.length])));
  const size = Buffer.alloc(4);
  size.writeUInt32LE(head.length);
  const chunks = [size, pad(head)];
  for (const p of parts) {
    const n = p.pos.length / 3;
    if (n > 65535) throw new Error(`${p.name} has too many points: ${n}`);
    const nor = new Int8Array(n * 4);
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < 3; c++) nor[i * 4 + c] = Math.round(p.nor[i * 3 + c] * 127);
      nor[i * 4 + 3] = Math.round(p.ao[i] * 127);
    }
    chunks.push(
      pad(Buffer.from(Int16Array.from(p.pos, (v) => Math.round(v * 10000)).buffer)),
      Buffer.from(nor.buffer),
      pad(Buffer.from(Uint16Array.from(p.index).buffer)),
    );
  }
  const out = gzipSync(Buffer.concat(chunks), { level: 9 });
  writeFileSync(new URL((file.startsWith("mannequin") ? "./blender/" : "../public/film/") + file, import.meta.url), out);
  console.log(file, (out.length / 1e6).toFixed(2), "MB", parts.map((p) => `${p.name} ${p.index.length / 3}`).join(", "));
}

// The bare traveller. tools/blender/traveller.py poses this and drapes the cloth over it.
write("mannequin.bin", [
  mesh("body", body, [-0.28, 0.78, -0.18], [0.28, 1.82, 0.18], 0.018, 0.05),
  mesh("upperArm", upperArm, [-0.1, -0.36, -0.1], [0.1, 0.1, 0.1], 0.012),
  mesh("foreArm", foreArm, [-0.09, -0.39, -0.09], [0.09, 0.08, 0.09], 0.006, 0.02),
  mesh("thigh", thigh, [-0.12, -0.54, -0.12], [0.12, 0.12, 0.12], 0.016),
  mesh("shin", shin, [-0.1, -0.5, -0.2], [0.1, 0.1, 0.1], 0.009, 0.03),
]);
write("colossi.bin", Object.entries(taken).map(([name, cut]) =>
  mesh(name, (p) => Math.max(saint(p) + wear(p), -cut(p)), [-0.42, -0.03, -0.36], [0.42, 1.84, 0.34], 0.0135, 0.11)));
/* ---- The heart in the vault. About 1.2 tall, front towards +Z. ---- */

/** Distance to a chain of capsules. */
const chain = (p: P, points: P[], r: number, k = 0.03) => points.slice(1).reduce((d, b, i) => smin(d, capsule(p, points[i], b, r, r), k), 1e3);
/** Arteries over the front, drawn flat: x, y, then half width. */
const ARTERIES: [number, number, number][][] = [
  [[0.07, 0.14, 0.02], [0.065, 0.02, 0.02], [0.09, -0.12, 0.018], [0.1, -0.26, 0.015], [0.15, -0.42, 0.01]],
  [[0.068, 0.0, 0.014], [0.14, -0.08, 0.013], [0.2, -0.2, 0.009]], [[0.09, -0.12, 0.013], [0.15, -0.2, 0.011], [0.19, -0.31, 0.008]],
  [[0.085, -0.1, 0.012], [0.02, -0.18, 0.011], [-0.02, -0.28, 0.008]], [[0.1, -0.25, 0.011], [0.06, -0.33, 0.008]],
  [[-0.04, 0.12, 0.019], [-0.14, 0.06, 0.019], [-0.235, -0.03, 0.017], [-0.23, -0.16, 0.013], [-0.13, -0.28, 0.009]],
  [[-0.15, 0.05, 0.012], [-0.12, -0.06, 0.011], [-0.06, -0.14, 0.008]], [[-0.235, -0.06, 0.011], [-0.15, -0.13, 0.009], [-0.1, -0.21, 0.007]],
];
function heart(p: P) {
  const [x, y, z] = p;
  let d = ellipsoid(p, [0.03, -0.07, 0], [0.245, 0.3, 0.205]);
  d = smin(d, capsule(p, [0.04, -0.1, 0.01], [0.15, -0.42, 0.04], 0.195, 0.065), 0.1);
  d = smin(d, ellipsoid(p, [-0.1, -0.07, 0.07], [0.195, 0.235, 0.155]), 0.06);
  // Arteries lie on the muscle, sunk in slightly at the sides.
  if (z > -0.06) {
    let lift = 0;
    for (const line of ARTERIES) for (let i = 1; i < line.length; i++) {
      const [ax, ay, aw] = line[i - 1];
      const [bx, by, bw] = line[i];
      const t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2));
      const w = mix(aw, bw, t);
      const away = len(x - ax - (bx - ax) * t + Math.sin(y * 60) * 0.004, y - ay - (by - ay) * t + Math.sin(x * 55) * 0.004) / w;
      lift = Math.max(lift, Math.sqrt(Math.max(0, 1 - away * away)) * w * 1.1);
    }
    d -= lift * ss(-0.06, 0.03, z);
  }
  // Muscle grain.
  d -= Math.sin(x * 46 + y * 30 + Math.sin(y * 19) * 1.5) * 0.0014;
  d = smin(d, ellipsoid(p, [-0.235, 0.15, 0.0], [0.125, 0.15, 0.135]) - Math.sin(y * 50 + z * 20) * 0.002, 0.035);
  d = smin(d, ellipsoid(p, [0.16, 0.19, -0.08], [0.165, 0.11, 0.125]), 0.04);
  d = smin(d, ellipsoid(p, [0.215, 0.15, 0.07], [0.075, 0.06, 0.055]) - Math.sin(x * 70) * 0.003, 0.025);
  const tubes: [P[], number][] = [
    [[[-0.02, 0.08, 0.0], [-0.06, 0.28, 0.02], [-0.04, 0.42, 0.0], [0.04, 0.5, -0.05], [0.13, 0.48, -0.11], [0.18, 0.38, -0.16], [0.185, 0.24, -0.18]], 0.07],
    [[[0.05, 0.06, 0.11], [0.075, 0.24, 0.125], [0.09, 0.335, 0.07], [0.2, 0.375, 0.02], [0.35, 0.385, -0.02]], 0.062],
    [[[0.08, 0.32, 0.05], [-0.06, 0.345, -0.09], [-0.28, 0.35, -0.1]], 0.05],
    [[[-0.22, 0.16, -0.02], [-0.215, 0.36, -0.02], [-0.2, 0.56, -0.02]], 0.052],
    [[[-0.22, 0.05, -0.08], [-0.2, -0.16, -0.12], [-0.2, -0.3, -0.12]], 0.046],
    [[[-0.035, 0.43, 0.0], [-0.07, 0.64, 0.01]], 0.029],
    [[[0.045, 0.5, -0.05], [0.04, 0.69, -0.05]], 0.024],
    [[[0.11, 0.49, -0.1], [0.15, 0.67, -0.1]], 0.024],
    [[[0.24, 0.22, -0.12], [0.4, 0.25, -0.15]], 0.029],
    [[[0.24, 0.15, -0.12], [0.39, 0.13, -0.15]], 0.027],
  ];
  for (const [points, r] of tubes) d = smin(d, chain(p, points, r), 0.022);
  // Cut ends are open, where the walls are thick enough to show it.
  for (const [points, r] of tubes) {
    if (r < 0.045) continue;
    const b = points[points.length - 1];
    const a = points[points.length - 2];
    const l = len(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const u: P = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l];
    const along = (x - b[0]) * u[0] + (y - b[1]) * u[1] + (z - b[2]) * u[2];
    const round = len(x - b[0] - u[0] * along, y - b[1] - u[1] * along, z - b[2] - u[2] * along);
    d = Math.max(d, -Math.max(round - r * 0.62, -0.08 - along));
  }
  return d;
}
write("relics.bin", [mesh("heart", heart, [-0.46, -0.56, -0.34], [0.5, 0.76, 0.34], 0.0088, 0.08)]);
