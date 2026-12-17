/**
 * The hall as plain boxes, in metres. The light baker and the renderer both
 * read this file, so the light always belongs to the room it falls on.
 * The visitor enters at +Z and faces -Z, towards the slot.
 */
export type V3 = [number, number, number];
export type Surface = "wall" | "floor" | "step";
export type Block = { min: V3; max: V3; surface: Surface; /** Faces nobody can see: +x -x +y -y +z -z */ skip?: string[] };

export const HALL = { half: 7, height: 17, near: 6, far: -44, nave: 4.9 };
export const SLOT = { half: 0.55, y0: 0, y1: 17 };
export const WELL = { half: 2.1, z0: -33, z1: -27, top: 19.4 };
export const MACHINE: V3 = [0, 1.95, -30];

const { half: W, height: H, near: N, far: F } = HALL;
const T = 0.9;

export const BLOCKS: Block[] = [
  { min: [-W - T, -T, F - T], max: [W + T, 0, N + T], surface: "floor", skip: ["+x", "-x", "-y", "+z", "-z"] },
  // Side walls and the wall behind the visitor.
  { min: [-W - T, 0, F - T], max: [-W, H, N + T], surface: "wall", skip: ["-x", "+y", "-y", "+z", "-z"] },
  { min: [W, 0, F - T], max: [W + T, H, N + T], surface: "wall", skip: ["+x", "+y", "-y", "+z", "-z"] },
  { min: [-W, 0, N], max: [W, H, N + T], surface: "wall", skip: ["+x", "-x", "+y", "-y", "+z"] },
  // The far wall, split by one slot from floor to roof.
  { min: [-W, 0, F - T], max: [-SLOT.half, H, F], surface: "wall", skip: ["-x", "+y", "-y", "-z"] },
  { min: [SLOT.half, 0, F - T], max: [W, H, F], surface: "wall", skip: ["+x", "+y", "-y", "-z"] },
  // Roof, open in one place above the machine.
  { min: [-W, H, WELL.z1], max: [W, WELL.top, N + T], surface: "wall", skip: ["+x", "-x", "+y", "+z"] },
  { min: [-W, H, F - T], max: [W, WELL.top, WELL.z0], surface: "wall", skip: ["+x", "-x", "+y", "-z"] },
  { min: [-W, H, WELL.z0], max: [-WELL.half, WELL.top, WELL.z1], surface: "wall", skip: ["-x", "+y", "+z", "-z"] },
  { min: [WELL.half, H, WELL.z0], max: [W, WELL.top, WELL.z1], surface: "wall", skip: ["+x", "+y", "+z", "-z"] },
  // Fins.
  ...[1.5, -4, -9.5, -15, -20.5, -26, -34, -39.5].flatMap((z): Block[] => [
    { min: [-W, 0, z - 0.4], max: [-HALL.nave, H, z + 0.4], surface: "wall", skip: ["-x", "+y", "-y"] },
    { min: [HALL.nave, 0, z - 0.4], max: [W, H, z + 0.4], surface: "wall", skip: ["+x", "+y", "-y"] },
  ]),
  // Machine plinth and one bench, for scale.
  { min: [-3.1, 0, -32.9], max: [3.1, 0.15, -27.1], surface: "step", skip: ["-y"] },
  { min: [-2.5, 0.15, -32.3], max: [2.5, 0.3, -27.7], surface: "step", skip: ["-y"] },
  { min: [3.5, 0, -15.5], max: [4.2, 0.46, -9], surface: "step", skip: ["-y"] },
];

/** The colossi: what was taken from each, where they stand, and which way they look. */
export const COLOSSUS = 3.5;
export const COLOSSI: { part: "mind" | "heart" | "middle"; at: V3; turn: number }[] = (
  [["mind", "middle", -6.75], ["heart", "mind", -12.25], ["middle", "heart", -17.75], ["mind", "middle", -23.25], ["heart", "mind", -36.75]] as const
).flatMap(([left, right, z]) => [
  { part: left, at: [-5.35, 0, z] as V3, turn: -Math.PI / 2 - 0.85 },
  { part: right, at: [5.35, 0, z] as V3, turn: Math.PI / 2 + 0.85 },
]);

/** Blocks light in the bake, drawn elsewhere. */
export const OCCLUDERS: { min: V3; max: V3 }[] = COLOSSI.flatMap(({ at: [x, , z] }) => [
  { min: [x - 0.75, 0, z - 0.75] as V3, max: [x + 0.75, 3.9, z + 0.75] as V3 },
  { min: [x - 0.6, 3.9, z - 0.5] as V3, max: [x + 0.6, 6, z + 0.5] as V3 },
]);

const norm = (v: V3): V3 => {
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
};
/** Towards the sun: low, and almost square to the slot. */
export const SUN: V3 = norm([0.034, 0.21, -1]);
export const SUN_LIGHT: V3 = [19, 12.6, 7.6];

/** Dusk sky, as radiance. */
export function sky(dx: number, dy: number, dz: number): V3 {
  const up = Math.max(0, dy);
  const glow = Math.pow(Math.max(0, dx * SUN[0] + dy * SUN[1] + dz * SUN[2]), 12);
  const k = Math.pow(1 - up, 3.5);
  return [0.85 + k * 1.3 + glow * 3.6, 1.12 + k * 1.0 + glow * 2.3, 1.6 + k * 0.8 + glow * 1.3];
}

export type Chart = { block: number; face: string; u: number; v: number; w: number; h: number; size: [number, number] };
export const ATLAS = 1024;
const DENSITY = 8;
const PAD = 2;
export const FACES = ["+x", "-x", "+y", "-y", "+z", "-z"] as const;

/** World axes a face is unwrapped along. */
export const faceAxes = (face: string): { n: number; s: number; a: number; b: number } => {
  const n = "xyz".indexOf(face[1]);
  return { n, s: face[0] === "+" ? 1 : -1, a: n === 0 ? 2 : 0, b: n === 1 ? 2 : 1 };
};

/** Packs every visible face into one lightmap. Deterministic, so baker and renderer agree. */
export function layout(): { charts: Chart[]; height: number } {
  const charts: Chart[] = [];
  BLOCKS.forEach((b, block) => {
    for (const face of FACES) {
      if (b.skip?.includes(face)) continue;
      const { a, b: bb } = faceAxes(face);
      const size: [number, number] = [b.max[a] - b.min[a], b.max[bb] - b.min[bb]];
      charts.push({ block, face, u: 0, v: 0, w: Math.max(4, Math.ceil(size[0] * DENSITY)), h: Math.max(4, Math.ceil(size[1] * DENSITY)), size });
    }
  });
  let x = 0;
  let y = 0;
  let row = 0;
  for (const c of [...charts].sort((p, q) => q.h - p.h || q.w - p.w || p.block - q.block || (p.face < q.face ? -1 : 1))) {
    if (x + c.w + PAD * 2 > ATLAS) {
      x = 0;
      y += row;
      row = 0;
    }
    c.u = x + PAD;
    c.v = y + PAD;
    x += c.w + PAD * 2;
    row = Math.max(row, c.h + PAD * 2);
  }
  return { charts, height: Math.ceil((y + row) / 4) * 4 };
}
