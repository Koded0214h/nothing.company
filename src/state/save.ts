import type { QualitySetting } from "@/engine/quality/quality";

export type Settings = {
  camera: "third" | "first";
  sensitivity: number;
  quality: QualitySetting;
  reducedMotion: boolean;
};
export type Save = { settings: Settings; discovered: string[] };

export const KEY = "nothing.v1";
export const defaults: Settings = { camera: "third", sensitivity: 1, quality: "auto", reducedMotion: false };

const record = (v: unknown): Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

/** Storage is editable by anyone, so every field is checked and bad ones fall back. */
export function parseSave(raw: string | null, known: readonly string[], base: Settings = defaults): Save {
  let data: unknown = null;
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {}
  const root = record(data);
  const s = record(root.settings);
  const pick = <T,>(v: unknown, allowed: readonly T[], or: T) => (allowed.includes(v as T) ? (v as T) : or);
  return {
    settings: {
      camera: pick(s.camera, ["third", "first"] as const, base.camera),
      sensitivity:
        typeof s.sensitivity === "number" && Number.isFinite(s.sensitivity)
          ? Math.min(2.5, Math.max(0.2, s.sensitivity))
          : base.sensitivity,
      quality: pick(s.quality, ["auto", "low", "medium", "high"] as const, base.quality),
      reducedMotion: typeof s.reducedMotion === "boolean" ? s.reducedMotion : base.reducedMotion,
    },
    discovered: Array.isArray(root.discovered)
      ? [...new Set(root.discovered.filter((d): d is string => typeof d === "string" && known.includes(d)))]
      : [],
  };
}
