/** Pure wall maths. One spec drives both what is drawn and what is solid. */
export type Opening = {
  /** Centre along the wall, measured from the wall's centre. */
  x: number;
  /** Bottom edge above the wall's base. Zero makes a doorway. */
  y: number;
  w: number;
  /** Full height, including the arch if there is one. */
  h: number;
  arch?: boolean;
};

export type WallSpec = {
  /** Length, height, thickness. */
  size: [number, number, number];
  /** Centre of the base. */
  position: [number, number, number];
  rotationY?: number;
  openings?: Opening[];
};

export type Box = { size: [number, number, number]; center: [number, number, number] };

/** Solid boxes left over once the openings are removed, in wall-local space. */
export function wallBoxes({ size: [w, h, t], openings = [] }: WallSpec): Box[] {
  const boxes: Box[] = [];
  const add = (x0: number, x1: number, y0: number, y1: number) => {
    if (x1 - x0 > 1e-4 && y1 - y0 > 1e-4)
      boxes.push({ size: [x1 - x0, y1 - y0, t], center: [(x0 + x1) / 2, (y0 + y1) / 2, 0] });
  };
  let x = -w / 2;
  for (const o of [...openings].sort((a, b) => a.x - b.x)) {
    const left = o.x - o.w / 2;
    const right = o.x + o.w / 2;
    if (left < x - 1e-4 || right > w / 2 + 1e-4 || o.y < 0 || o.y + o.h > h + 1e-4)
      throw new Error("Wall openings must fit inside the wall and must not overlap");
    add(x, left, 0, h);
    add(left, right, 0, o.y);
    add(left, right, o.y + o.h, h);
    x = right;
  }
  add(x, w / 2, 0, h);
  return boxes;
}
