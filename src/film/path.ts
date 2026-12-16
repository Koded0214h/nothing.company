import { Vector3 } from "three";
import { HALL, MACHINE, SUN } from "./room.ts";

type Key = [p: number, ...values: number[]];

/** Smooth curve through keys. Equal neighbours hold still instead of overshooting. */
export function track(keys: Key[]) {
  const n = keys[0].length - 1;
  const slope = keys.map((k, i) =>
    Array.from({ length: n }, (_, c) => {
      const a = keys[i - 1];
      const b = keys[i + 1];
      if (!a || !b) return 0;
      const l = (k[c + 1] - a[c + 1]) / (k[0] - a[0]);
      const r = (b[c + 1] - k[c + 1]) / (b[0] - k[0]);
      return l * r <= 0 ? 0 : (2 * l * r) / (l + r);
    }),
  );
  return (p: number, out: number[]) => {
    let i = 0;
    while (i < keys.length - 2 && p > keys[i + 1][0]) i++;
    const a = keys[i];
    const b = keys[i + 1];
    const w = b[0] - a[0];
    const t = Math.min(1, Math.max(0, (p - a[0]) / w));
    const t2 = t * t;
    const t3 = t2 * t;
    for (let c = 0; c < n; c++)
      out[c] = (2 * t3 - 3 * t2 + 1) * a[c + 1] + (t3 - 2 * t2 + t) * w * slope[i][c] + (3 * t2 - 2 * t3) * b[c + 1] + (t3 - t2) * w * slope[i + 1][c];
    return out;
  };
}

const walk = track([[0, 0.6], [0.04, 0.2], [0.14, -4.5], [0.3, -13.5], [0.44, -21.6], [0.52, -24.3], [1, -24.3]]);
const one = [0];
/** The visitor walks in the blade of sunlight, which drifts a little as it crosses the hall. */
export function walker(p: number, out: Vector3) {
  const z = walk(p, one)[0];
  return out.set(((z - HALL.far) * SUN[0]) / SUN[2], 0, z);
}

/** Once the machine is close, both views share these shots: position, target, lens, focus distance. */
const [mx, my, mz] = MACHINE;
const shared = track([
  [0.5, 0.5, 1.7, -23.6, mx, my, mz, 36],
  [0.59, 1.5, 1.95, -23.7, mx, my - 0.4, mz, 34],
  [0.74, 1.2, 1.95, -23.9, mx, my - 0.4, mz, 34],
  [0.82, 1.1, 1.72, -26.7, mx + 0.85, my, mz, 36],
  [0.9, -2.3, 6, -18, 0, 3.2, -32, 40],
  [1, -0.4, 12.2, 3.6, 0, 5.2, -34, 44],
]);
const ahead = track([[0, 0, 5.2, -44], [0.1, 0, 4.6, -44], [0.26, 0, 7.5, -38], [0.36, 0, 5.5, -32], [0.46, 0, 2.1, -30], [1, 0, 2, -30]]);
const behind = track([[0, 0.75, 1.15, 4.9, 35], [0.1, 1.1, 1.25, 4.6, 36], [0.26, 1.45, 1.1, 4.4, 40], [0.42, 1.25, 1.55, 3.7, 38], [0.52, 1, 1.75, 2.6, 36], [1, 1, 1.75, 2.6, 36]]);

export type Shot = { position: Vector3; target: Vector3; fov: number; focus: number };
const v: number[] = [];
const at = new Vector3();

/** `third` runs from 0, through the visitor's eyes, to 1, behind them. */
export function shoot(p: number, third: number, out: Shot) {
  walker(p, at);
  ahead(p, v);
  out.target.set(v[0], v[1], v[2]);
  behind(p, v);
  out.position.set(at.x + v[0] * third, 1.66 + (v[1] - 1.66) * third, at.z - 0.15 + (v[2] + 0.15) * third);
  out.fov = 40 + (v[3] - 40) * third;
  const own = out.position.distanceTo(out.target);
  out.focus = own + (Math.hypot(v[0], v[2]) - own) * third * (1 - smooth(0.3, 0.44, p));
  const k = smooth(0.48, 0.59, p);
  if (k > 0) {
    shared(Math.max(0.5, p), v);
    at.set(v[0], v[1], v[2]);
    out.position.lerp(at, k);
    at.set(v[3], v[4], v[5]);
    out.target.lerp(at, k);
    out.fov += (v[6] - out.fov) * k;
    out.focus += (out.position.distanceTo(out.target) - 0.4 - out.focus) * k;
  }
  return out;
}

export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
