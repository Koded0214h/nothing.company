"use client";
import { useEffect, useRef } from "react";
import { create } from "zustand";
import { input } from "../input/input";
import { player } from "../player/player";

export interface Interactable {
  id: string;
  name: string;
  interactionLabel: string;
  interactionDistance: number;
  position: [number, number, number];
  /** Direction the object faces on the ground plane. Only reachable from that side. */
  front?: [number, number];
  canInteract(): boolean;
  interact(): void;
}

const registry = new Map<string, () => Interactable>();

export const useTarget = create<{ id: string | null; name: string; label: string }>(() => ({
  id: null,
  name: "",
  label: "",
}));

export function useInteractable(item: Interactable) {
  const latest = useRef(item);
  useEffect(() => {
    latest.current = item;
  });
  useEffect(() => {
    const read = () => latest.current;
    registry.set(item.id, read);
    return () => {
      if (registry.get(item.id) === read) registry.delete(item.id);
    };
  }, [item.id]);
}

/** The best candidate is near, reachable and roughly where the visitor looks. */
export function findTarget(): Interactable | null {
  let best: Interactable | null = null;
  let score = Infinity;
  const fx = -Math.sin(input.yaw);
  const fz = -Math.cos(input.yaw);
  for (const read of registry.values()) {
    const item = read();
    const dx = item.position[0] - player.position.x;
    const dz = item.position[2] - player.position.z;
    const distance = Math.hypot(dx, dz);
    if (distance > item.interactionDistance) continue;
    if (Math.abs(item.position[1] - player.position.y - 1.1) > 2) continue;
    if (item.front && -dx * item.front[0] - dz * item.front[1] < 0) continue;
    const facing = distance < 0.6 ? 1 : (dx * fx + dz * fz) / distance;
    if (facing < 0.35) continue;
    if (!item.canInteract()) continue;
    const s = distance - facing * 2;
    if (s < score) {
      score = s;
      best = item;
    }
  }
  return best;
}

export function updateTarget(enabled: boolean) {
  const item = enabled ? findTarget() : null;
  const now = useTarget.getState();
  const label = item?.interactionLabel ?? now.label;
  if ((item?.id ?? null) !== now.id || label !== now.label) {
    useTarget.setState({ id: item?.id ?? null, name: item?.name ?? now.name, label });
  }
}

export const interactWithTarget = () => findTarget()?.interact();
