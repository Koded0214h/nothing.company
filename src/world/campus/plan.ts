/** Every position that more than one file needs. Metres, +Z is south, the gate is at z = 42. */
type V3 = [number, number, number];

export const SPAWN: V3 = [5.2, 0, 36];
export const POOL = { x: 3, z0: 2, z1: 28 };
export const PLINTH: V3 = [13, 0, 8];
export const STAIR = { x: 23, z0: 27, steps: 28, rise: 0.2, run: 0.34 };
export const TREE: V3 = [-11, 0, 22];
export const BENCH: V3 = [-6.6, 0, 22];
export const HQ = { front: -8, door: -12.2, back: -29.4, side: 15.4, lobby: 9.8, ceiling: 9 };
export const DESK: V3 = [0, 0, -24.4];
export const RECEPTIONIST: V3 = [0, 0, -25.7];
export const DIRECTORY: V3 = [5.6, 0, -16.5];
export const PHONE: V3 = [-7.9, 0, -24.6];
export const CHAIRS: V3[] = [-15.2, -16.8, -18.4].map((z) => [-8.2, 0, z]);
export const ELEVATOR_Z = -21.4;
export const CROOKED_Z = -23.3;
export const SECRET_Z = -25.4;
export const ARCHIVE = { x0: 10.2, x1: 15.4, z0: -29.4, z1: -21.6, h: 3.2 };
export const REPORT: V3 = [12.9, 0, -27.6];

export const ROOMS = [
  { min: [-HQ.lobby, 0, HQ.back] as V3, max: [HQ.lobby, HQ.ceiling, HQ.door - 0.2] as V3, light: [1.5, 1.28, 1.02] as V3 },
  { min: [ARCHIVE.x0, 0, ARCHIVE.z0] as V3, max: [ARCHIVE.x1, ARCHIVE.h, ARCHIVE.z1] as V3, light: [0.26, 0.2, 0.17] as V3 },
  { min: [-HQ.side, 0, HQ.door + 0.2] as V3, max: [HQ.side, HQ.ceiling, HQ.front - 0.4] as V3, light: [1.15, 1.0, 0.9] as V3 },
];

export function locationAt(x: number, z: number): "archive" | "headquarters" | "forecourt" {
  if (x > ARCHIVE.x0 - 0.1 && x < ARCHIVE.x1 + 0.2 && z < ARCHIVE.z1 && z > ARCHIVE.z0) return "archive";
  if (Math.abs(x) < 16 && z < HQ.door) return "headquarters";
  return "forecourt";
}
