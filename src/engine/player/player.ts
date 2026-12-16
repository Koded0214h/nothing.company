import { Vector3 } from "three";

export type Seat = { position: [number, number, number]; yaw: number };

/** Live character state, shared by the body, the figure and both cameras. */
export const player = {
  position: new Vector3(0, 0, 0),
  velocity: new Vector3(),
  facing: Math.PI,
  grounded: true,
  seat: null as Seat | null,
  /** Where to stand when leaving a seat. */
  standAt: new Vector3(),
  teleport: null as Vector3 | null,
};

export function sit(seat: Seat) {
  player.standAt.copy(player.position);
  player.seat = seat;
}
