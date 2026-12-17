/** Every word in the film, and when it is on screen: 0 to 1 is the hall, 1 to 2 the vault. */
export const lines: { from: number; to: number; text: string; small?: string }[] = [
  { from: -1, to: 0.06, text: "Welcome. We’ve been expecting you." },
  { from: 0.11, to: 0.2, text: "Other companies add things." },
  { from: 0.23, to: 0.33, text: "We take them away." },
  { from: 0.39, to: 0.49, text: "This is the extractor.", small: "It is emptying one cubic metre." },
  { from: 0.79, to: 0.87, text: "One cubic metre of nothing.", small: "Guaranteed for life." },
  { from: 1.17, to: 1.28, text: "Everything we take, we keep." },
  { from: 1.33, to: 1.46, text: "One mind.", small: "It was very busy. Give it a spin." },
  { from: 1.51, to: 1.64, text: "One heart.", small: "Heavier than it looks." },
  { from: 1.69, to: 1.8, text: "One eye.", small: "Nothing gets past it." },
];
/** Shown while loading, as each piece turns up. */
export const tasks = {
  start: "Finding an empty space",
  floor: "Laying the floor",
  walls: "Raising the walls",
  light: "Letting the light in",
  giants: "Standing the giants up",
  machine: "Laying out the machine",
  traveller: "Waking the traveller",
  vault: "Unpacking a brain, a heart and an eye",
  last: "Holding everything still",
};
export const stages = [
  "Dust is leaving the cube.",
  "Now the light.",
  "Now the sound.",
  "That’s everything. There is nothing in it.",
];
export const ending = { from: 0.94, to: 1.045, text: "NOTHING™", small: "Go on. Fall in." };
export const eater = {
  from: 1.87,
  ask: "What should we take away?",
  again: "Anything else?",
  examples: ["Mondays", "My ex", "Unread emails", "Small talk", "That one meeting", "Regret"],
  button: "Take it",
  note: "It isn’t sent or saved anywhere. It’s just gone.",
  after: ["You won’t miss it.", "No refunds.", "It didn’t even struggle.", "We never liked it either.", "Lighter already."],
};
