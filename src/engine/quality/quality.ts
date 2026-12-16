"use client";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";

export type Tier = "low" | "medium" | "high";
export type QualitySetting = Tier | "auto";

export const TIERS: Record<Tier, { dpr: number; shadow: number; reflection: number }> = {
  low: { dpr: 0.85, shadow: 1024, reflection: 0 },
  medium: { dpr: 1.25, shadow: 2048, reflection: 512 },
  high: { dpr: 1.75, shadow: 4096, reflection: 1024 },
};

const ORDER: Tier[] = ["low", "medium", "high"];

/** Steps the tier to suit the measured frame rate. Never climbs back to a tier that failed. */
export function AutoQuality({ tier, onChange }: { tier: Tier; onChange: (t: Tier) => void }) {
  const s = useRef({ time: 0, frames: 0, settle: 2, ceiling: 2, good: 0 });
  useFrame((_, dt) => {
    const q = s.current;
    // A long gap means the tab was hidden, not that the scene is slow.
    if (dt > 0.4) return void Object.assign(q, { time: 0, frames: 0, settle: 1 });
    if (q.settle > 0) return void (q.settle -= dt);
    q.time += dt;
    q.frames++;
    if (q.time < 2) return;
    const fps = q.frames / q.time;
    const i = ORDER.indexOf(tier);
    q.time = q.frames = 0;
    q.good = fps > 56 ? q.good + 1 : 0;
    if (fps < 46 && i > 0) {
      q.ceiling = i - 1;
      q.settle = 2;
      onChange(ORDER[i - 1]);
    } else if (q.good >= 3 && i < q.ceiling) {
      q.good = 0;
      q.settle = 2;
      onChange(ORDER[i + 1]);
    }
  });
  return null;
}
