/** Every word in the film, and when it is on screen. */
export const lines: { from: number; to: number; text: string; small?: string }[] = [
  { from: -1, to: 0.06, text: "Welcome. We’ve been expecting you." },
  { from: 0.11, to: 0.2, text: "Other companies add things." },
  { from: 0.23, to: 0.33, text: "We take them away." },
  { from: 0.39, to: 0.49, text: "This is the extractor.", small: "It is emptying one cubic metre." },
  { from: 0.79, to: 0.87, text: "One cubic metre of nothing.", small: "Guaranteed for life." },
];
export const stages = [
  "Dust is leaving the cube.",
  "Now the light.",
  "Now the sound.",
  "That’s everything. There is nothing in it.",
];
export const ending = { from: 0.94, text: "NOTHING™", small: "The rest of the building is still being emptied." };
