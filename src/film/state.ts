import { create } from "zustand";

/** Values that change every frame. */
export const film = {
  /** Place in the film, 0 to 1, smoothed. */
  p: 0,
  /** Ring angle in radians, and its speed. */
  turn: 0,
  spin: 0,
  holding: false,
  pointer: { x: 0, y: 0 },
  /** Development only: a free camera, as position and target. */
  inspect: null as [[number, number, number], [number, number, number]] | null,
};

export const TURN_TO_FINISH = Math.PI * 2 * 1.5;
/** How much has been taken out of the cube, 0 to 1. */
export const extracted = () => Math.min(1, Math.max(0, film.turn / TURN_TO_FINISH));

/** The stretch of film where the ring can be turned. */
export const HANDS_ON: [number, number] = [0.55, 0.77];
export const handsOn = () => film.p > HANDS_ON[0] && film.p < HANDS_ON[1];

type Ui = {
  loaded: number;
  ready: boolean;
  view: "third" | "first";
  sound: boolean;
  line: number;
  /** Stage of the extraction, 0 to 3. */
  stage: number;
  hands: boolean;
  switchable: boolean;
};
export const useFilm = create<Ui>(() => ({
  loaded: 0, ready: false, view: "third", sound: false, line: 0, stage: 0, hands: false, switchable: true,
}));
