"use client";
import { create } from "zustand";
import { conversations } from "@/content/dialogue";
import { locations, type LocationId } from "@/content/locations";
import type { Tier } from "@/engine/quality/quality";
import { KEY, defaults, parseSave, type Settings } from "./save";

export type Mode = "entry" | "explore" | "talk" | "read" | "paused";

type Game = {
  mode: Mode;
  ready: boolean;
  settings: Settings;
  /** The tier in use when quality is set to auto. */
  autoTier: Tier;
  location: LocationId;
  discovered: string[];
  talk: { id: string; line: string } | null;
  doc: string | null;
  talked: string[];
  doorsOpen: boolean;
  frameStraight: boolean;
};

export const useGame = create<Game>(() => ({
  mode: "entry",
  ready: false,
  settings: defaults,
  autoTier: "medium",
  location: "forecourt",
  discovered: [],
  talk: null,
  doc: null,
  talked: [],
  doorsOpen: false,
  frameStraight: false,
}));

const set = useGame.setState;
const get = useGame.getState;

function persist() {
  const { settings, discovered } = get();
  try {
    localStorage.setItem(KEY, JSON.stringify({ settings, discovered }));
  } catch {}
}

export function restore() {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {}
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  set(parseSave(raw, Object.keys(locations), { ...defaults, reducedMotion }));
}

export function changeSettings(patch: Partial<Settings>) {
  set({ settings: { ...get().settings, ...patch } });
  persist();
}

export const toggleCamera = () =>
  changeSettings({ camera: get().settings.camera === "third" ? "first" : "third" });

export function arrive(location: LocationId) {
  const s = get();
  if (s.location === location && s.discovered.includes(location)) return;
  set({ location, discovered: s.discovered.includes(location) ? s.discovered : [...s.discovered, location] });
  persist();
}

export function talkTo(id: string) {
  const c = conversations[id];
  const line = get().talked.includes(id) ? (c.again ?? c.start) : c.start;
  set({ mode: "talk", talk: { id, line } });
}

export function choose(index: number) {
  const { talk, talked } = get();
  if (!talk) return;
  const choice = conversations[talk.id].lines[talk.line].choices[index];
  if (!choice) return;
  if (choice.to) set({ talk: { id: talk.id, line: choice.to } });
  else set({ mode: "explore", talk: null, talked: talked.includes(talk.id) ? talked : [...talked, talk.id] });
}

export function endTalk() {
  const { talk, talked } = get();
  if (talk) set({ mode: "explore", talk: null, talked: talked.includes(talk.id) ? talked : [...talked, talk.id] });
}

export const read = (doc: string) => set({ mode: "read", doc });
export const stopReading = () => set({ mode: "explore", doc: null });

export const currentTier = (s: Game): Tier => (s.settings.quality === "auto" ? s.autoTier : s.settings.quality);
