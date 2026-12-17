import { Vector3 } from "three";
import { create } from "zustand";

/** Values that change every frame. */
export const film = {
  /** Scroll position, 0 to 1, smoothed. Split into the two places below. */
  s: 0,
  /** Place in the hall, 0 to 1. */
  p: 0,
  /** Place in the vault, 0 to 1. */
  v: 0,
  /** Seconds of rainfall so far. Stops when the rain does. */
  rain: 0,
  pour: 1,
  /** How many of the shaders are ready, 0 to 1. Only for the loading figure. */
  warmth: 0,
  /** Words given to the void, and how hard it is swallowing right now. */
  fed: 0,
  gulp: 0,
  /** Ring angle in radians, and its speed. */
  turn: 0,
  spin: 0,
  holding: false,
  pointer: { x: 0, y: 0 },
  /** Development only: a free camera, as position and target. */
  inspect: null as [[number, number, number], [number, number, number]] | null,
};

/** What happens before the film: the hall is drawn in dust as it loads, put together, and then becomes real. */
export const opening = {
  /** Whether the real picture is being drawn yet. */
  real: false,
  /** How many metres away the real picture begins. Nearer than this there is only dust. 0 is all real. */
  front: 1e5,
  /** The camera: 0 is outside looking at the whole hall, 1 is the first shot. */
  fly: 0,
  done: false,
};

/** How much of the scroll belongs to the hall. */
export const SPLIT = 0.59;
/** The vault begins with a fall into the void. The scene changes while the screen is black. */
export const DIVE = 0.1;

export const TURN_TO_FINISH = Math.PI * 2 * 1.5;
/** How much has been taken out of the cube, 0 to 1. */
export const extracted = () => Math.min(1, Math.max(0, film.turn / TURN_TO_FINISH));
/** The same, but the machine finishes by itself for anyone who scrolls on without turning it. */
export const emptied = () => Math.max(extracted(), Math.min(1, Math.max(0, (film.p - 0.765) / 0.035)));

/** What is left in the cube afterwards: a ball of nothing, which light bends around. */
export const nothing = { at: new Vector3(), radius: 0 };

/** The stretch of film where the ring can be turned. */
export const HANDS_ON: [number, number] = [0.55, 0.77];
export const handsOn = () => film.p > HANDS_ON[0] && film.p < HANDS_ON[1];

type Ui = {
  /** 0 to 1: files and shaders together. */
  loaded: number;
  /** What is being put in place right now. */
  task: string;
  /** The waiting is over and the opening is playing. */
  open: boolean;
  ready: boolean;
  view: "third" | "first";
  sound: boolean;
  line: number;
  /** Stage of the extraction, 0 to 3. */
  stage: number;
  hands: boolean;
  white: boolean;
  switchable: boolean;
};
export const useFilm = create<Ui>(() => ({
  loaded: 0, task: "", open: false, ready: false, view: "third", sound: false, line: 0, stage: 0, hands: false, white: false, switchable: true,
}));
