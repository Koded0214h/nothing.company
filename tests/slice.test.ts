import { describe, expect, it } from "vitest";
import { conversations } from "@/content/dialogue";
import { defaults, parseSave } from "@/state/save";
import { wallBoxes, type WallSpec } from "@/world/kit/wall";

const wall = (openings: WallSpec["openings"]): WallSpec => ({ size: [10, 4, 0.5], position: [0, 0, 0], openings });
const solidAt = (spec: WallSpec, x: number, y: number) =>
  wallBoxes(spec).some((b) => Math.abs(x - b.center[0]) < b.size[0] / 2 && Math.abs(y - b.center[1]) < b.size[1] / 2);

describe("walls", () => {
  it("are one box when plain", () => expect(wallBoxes(wall([]))).toHaveLength(1));

  it("are open inside every opening and solid everywhere else", () => {
    const openings = [
      { x: 3, y: 1, w: 1, h: 1 },
      { x: -2, y: 0, w: 2, h: 3 },
    ];
    const spec = wall(openings);
    for (let x = -4.95; x < 5; x += 0.1)
      for (let y = 0.05; y < 4; y += 0.1) {
        const open = openings.some((o) => Math.abs(x - o.x) < o.w / 2 && y > o.y && y < o.y + o.h);
        expect(solidAt(spec, x, y), `at ${x.toFixed(2)}, ${y.toFixed(2)}`).toBe(!open);
      }
  });

  it("reject openings that overlap or stick out", () => {
    expect(() => wallBoxes(wall([{ x: 0, y: 0, w: 2, h: 2 }, { x: 1, y: 0, w: 2, h: 2 }]))).toThrow();
    expect(() => wallBoxes(wall([{ x: 4.8, y: 0, w: 2, h: 2 }]))).toThrow();
    expect(() => wallBoxes(wall([{ x: 0, y: 2, w: 1, h: 3 }]))).toThrow();
  });
});

describe.each(Object.entries(conversations))("conversation: %s", (_, c) => {
  const starts = [c.start, ...(c.again ? [c.again] : [])];

  it("only links to lines that exist", () => {
    for (const id of starts) expect(c.lines).toHaveProperty(id);
    for (const line of Object.values(c.lines)) {
      expect(line.choices.length).toBeGreaterThan(0);
      for (const choice of line.choices) if (choice.to) expect(c.lines).toHaveProperty(choice.to);
    }
  });

  it("can reach every line, and can leave from every line", () => {
    const reach = (from: string[]) => {
      const seen = new Set(from);
      for (const id of seen) for (const ch of c.lines[id].choices) if (ch.to) seen.add(ch.to);
      return seen;
    };
    expect([...reach(starts)].sort()).toEqual(Object.keys(c.lines).sort());
    for (const id of Object.keys(c.lines))
      expect([...reach([id])].some((l) => c.lines[l].choices.some((ch) => ch.to === null)), id).toBe(true);
  });
});

describe("saved data", () => {
  const known = ["forecourt", "archive"];
  it.each([null, "", "{", "null", "[]", "7", '{"settings":[],"discovered":{}}'])("falls back on %s", (raw) =>
    expect(parseSave(raw, known)).toEqual({ settings: defaults, discovered: [] }),
  );
  it("keeps good fields and drops bad ones", () => {
    const raw = JSON.stringify({
      settings: { camera: "first", sensitivity: 900, quality: "ultra", reducedMotion: "yes" },
      discovered: ["archive", "archive", "moon", 4],
    });
    expect(parseSave(raw, known)).toEqual({
      settings: { ...defaults, camera: "first", sensitivity: 2.5 },
      discovered: ["archive"],
    });
  });
});
