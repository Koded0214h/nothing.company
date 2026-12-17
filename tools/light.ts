/**
 * Bakes bounced light for the hall: `node tools/light.ts [samples]`.
 * A small path tracer over boxes. Direct sun is left out, because the renderer
 * adds it live with real shadows. Everything the sun bounces off is included.
 */
import { writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { gzipSync } from "node:zlib";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { ATLAS, BLOCKS, HALL, OCCLUDERS, SLOT, SUN, SUN_LIGHT, WELL, faceAxes, layout, sky } from "../src/film/room.ts";

const ALBEDO = { wall: [0.5, 0.485, 0.465], floor: [0.26, 0.25, 0.24], step: [0.4, 0.39, 0.375], dark: [0.1, 0.1, 0.1] };
const solids = [
  ...BLOCKS.map((b) => ({ min: b.min, max: b.max, albedo: ALBEDO[b.surface] })),
  ...OCCLUDERS.map((b) => ({ ...b, albedo: ALBEDO.dark })),
];
const N = solids.length;
const B = new Float64Array(N * 6);
solids.forEach((s, i) => B.set([...s.min, ...s.max], i * 6));

let hitBox = -1;
let hitAxis = 0;
function trace(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, any: boolean) {
  const ix = 1 / dx;
  const iy = 1 / dy;
  const iz = 1 / dz;
  let best = max;
  hitBox = -1;
  for (let i = 0, k = 0; i < N; i++, k += 6) {
    let a = (B[k] - ox) * ix;
    let b = (B[k + 3] - ox) * ix;
    const x0 = a < b ? a : b;
    const x1 = a < b ? b : a;
    a = (B[k + 1] - oy) * iy;
    b = (B[k + 4] - oy) * iy;
    const y0 = a < b ? a : b;
    const y1 = a < b ? b : a;
    a = (B[k + 2] - oz) * iz;
    b = (B[k + 5] - oz) * iz;
    const z0 = a < b ? a : b;
    const z1 = a < b ? b : a;
    const t0 = x0 > y0 ? (x0 > z0 ? x0 : z0) : y0 > z0 ? y0 : z0;
    const t1 = x1 < y1 ? (x1 < z1 ? x1 : z1) : y1 < z1 ? y1 : z1;
    if (t0 < t1 && t0 > 1e-5 && t0 < best) {
      if (any) return t0;
      best = t0;
      hitBox = i;
      hitAxis = t0 === x0 ? 0 : t0 === y0 ? 1 : 2;
    }
  }
  return best;
}

let seed = 1;
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Light arriving straight from the sky, sampled through the two openings. */
function openings(p: number[], n: number[], out: number[], k: number[]) {
  for (let which = 0; which < 2; which++) {
    const slot = which === 0;
    const q = slot
      ? [(rand() * 2 - 1) * SLOT.half, SLOT.y0 + rand() * (SLOT.y1 - SLOT.y0), HALL.far - 0.9]
      : [(rand() * 2 - 1) * WELL.half, WELL.top, WELL.z0 + rand() * (WELL.z1 - WELL.z0)];
    const area = slot ? 2 * SLOT.half * (SLOT.y1 - SLOT.y0) : 2 * WELL.half * (WELL.z1 - WELL.z0);
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const l = Math.hypot(d[0], d[1], d[2]);
    d[0] /= l; d[1] /= l; d[2] /= l;
    const c = d[0] * n[0] + d[1] * n[1] + d[2] * n[2];
    const cl = slot ? -d[2] : d[1];
    if (c <= 0 || cl <= 0) continue;
    if (trace(p[0], p[1], p[2], d[0], d[1], d[2], l, true) < l) continue;
    const g = (c * cl * area) / Math.max(l * l, 0.15);
    const s = sky(d[0], d[1], d[2]);
    for (let i = 0; i < 3; i++) out[i] += k[i] * s[i] * g;
  }
}

/** Irradiance at a point, without direct sun. */
function gather(p0: number[], n0: number[], samples: number) {
  const sum = [0, 0, 0];
  for (let s = 0; s < samples; s++) {
    let p = p0;
    let n = n0;
    const k = [1, 1, 1];
    openings(p, n, sum, k);
    for (let bounce = 0; bounce < 9; bounce++) {
      const r = Math.sqrt(rand());
      const a = rand() * Math.PI * 2;
      const t = Math.abs(n[1]) > 0.5 ? [1, 0, 0] : [0, 1, 0];
      const u = [t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]];
      const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
      const x = r * Math.cos(a);
      const y = r * Math.sin(a);
      const z = Math.sqrt(Math.max(1e-6, 1 - r * r));
      const d = [u[0] * x + v[0] * y + n[0] * z, u[1] * x + v[1] * y + n[1] * z, u[2] * x + v[2] * y + n[2] * z];
      const dist = trace(p[0], p[1], p[2], d[0], d[1], d[2], 1e9, false);
      if (hitBox < 0) break; // Left through an opening, already counted above.
      const albedo = solids[hitBox].albedo;
      n = [0, 0, 0];
      n[hitAxis] = d[hitAxis] > 0 ? -1 : 1;
      p = [p[0] + d[0] * dist + n[0] * 1e-3, p[1] + d[1] * dist + n[1] * 1e-3, p[2] + d[2] * dist + n[2] * 1e-3];
      for (let i = 0; i < 3; i++) k[i] *= albedo[i];
      const c = n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2];
      if (c > 0 && trace(p[0], p[1], p[2], SUN[0], SUN[1], SUN[2], 1e9, true) >= 1e9)
        for (let i = 0; i < 3; i++) sum[i] += k[i] * SUN_LIGHT[i] * c;
      openings(p, n, sum, k);
      if (bounce > 2) {
        const q = Math.max(k[0], k[1], k[2]) * 2;
        if (q < 1) {
          if (rand() > q) break;
          for (let i = 0; i < 3; i++) k[i] /= q;
        }
      }
    }
  }
  return sum.map((v) => v / samples);
}

const { charts, height } = layout();

if (!isMainThread) {
  parentPort!.on("message", ({ chart, samples }: { chart: number; samples: number }) => {
    const c = charts[chart];
    const b = BLOCKS[c.block];
    const { n, s, a, b: bb } = faceAxes(c.face);
    const normal = [0, 0, 0];
    normal[n] = s;
    const out = new Float32Array(c.w * c.h * 3);
    seed = chart * 7919 + workerData;
    for (let y = 0; y < c.h; y++)
      for (let x = 0; x < c.w; x++) {
        const p = [0, 0, 0];
        p[n] = (s > 0 ? b.max[n] : b.min[n]) + s * 2e-3;
        p[a] = b.min[a] + ((x + 0.5) / c.w) * c.size[0];
        p[bb] = b.min[bb] + ((y + 0.5) / c.h) * c.size[1];
        out.set(gather(p, normal, samples), (y * c.w + x) * 3);
      }
    parentPort!.postMessage({ chart, out });
  });
} else {
  const samples = Number(process.argv[2] ?? 192);
  const started = Date.now();
  const image = new Float32Array(ATLAS * height * 3);
  const queue = charts.map((_, i) => i).sort((p, q) => charts[q].w * charts[q].h - charts[p].w * charts[p].h);
  console.log(`${charts.length} surfaces, ${ATLAS}x${height}, ${samples} samples`);
  let left = queue.length;
  const workers = Array.from({ length: Math.max(1, availableParallelism() - 3) }, (_, i) => {
    const w = new Worker(new URL(import.meta.url), { workerData: i });
    const next = () => (queue.length ? w.postMessage({ chart: queue.shift(), samples }) : void w.terminate());
    w.on("message", ({ chart, out }: { chart: number; out: Float32Array }) => {
      const c = charts[chart];
      // Smooth the last of the noise within the surface, then bleed past its edge for filtering.
      const at = (x: number, y: number, i: number) => out[(Math.min(c.h - 1, Math.max(0, y)) * c.w + Math.min(c.w - 1, Math.max(0, x))) * 3 + i];
      for (let y = -2; y < c.h + 2; y++)
        for (let x = -2; x < c.w + 2; x++)
          for (let i = 0; i < 3; i++) {
            const cx = Math.min(c.w - 1, Math.max(0, x));
            const cy = Math.min(c.h - 1, Math.max(0, y));
            let v = 0;
            let t = 0;
            for (let oy = -1; oy <= 1; oy++)
              for (let ox = -1; ox <= 1; ox++) {
                const k = (ox ? 1 : 2) * (oy ? 1 : 2);
                v += at(cx + ox, cy + oy, i) * k;
                t += k;
              }
            image[((c.v + y) * ATLAS + c.u + x) * 3 + i] = v / t;
          }
      if (--left === 0) finish();
      next();
    });
    next();
    return w;
  });
  const finish = () => {
    // Shared-exponent RGB: full range in four bytes, and graphics cards can filter it.
    const packed = new Uint32Array(ATLAS * height);
    for (let i = 0; i < packed.length; i++) {
      const [r, g, b] = [image[i * 3], image[i * 3 + 1], image[i * 3 + 2]];
      const top = Math.max(r, g, b);
      if (top < 1e-9) continue;
      const e = Math.max(-16, Math.floor(Math.log2(top))) + 16;
      const k = 2 ** (e - 24);
      const q = (v: number) => Math.min(511, Math.round(v / k));
      packed[i] = (q(r) | (q(g) << 9) | (q(b) << 18) | (e << 27)) >>> 0;
    }
    writeFileSync(new URL("../public/film/light.bin", import.meta.url), gzipSync(packed, { level: 9 }));
    console.log(`done in ${((Date.now() - started) / 1000).toFixed(0)}s`);
    void workers;
  };
}
