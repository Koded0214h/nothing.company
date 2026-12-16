/** What each object is called and what the prompt says. Positions live with the world. */
export const interactables = {
  doors: { name: "Front doors", open: "Open", close: "Close", distance: 3.4 },
  receptionist: { name: "Reception", label: "Speak to the receptionist", distance: 3.6 },
  directory: { name: "Directory", label: "Find a department", distance: 3 },
  telephone: { name: "Telephone", label: "Pick up", distance: 2.4 },
  plinth: { name: "Monument", label: "Read the plaque", distance: 4.4 },
  bench: { name: "Bench", label: "Sit", distance: 2.4 },
  chair: { name: "Waiting chair", label: "Wait", distance: 1.9 },
  elevator: { name: "Elevator", label: "Call", distance: 2.6 },
  frame: { name: "Portrait of the founder", label: "Straighten it", distance: 2.4 },
  report: { name: "Incident report", label: "Read", distance: 2.4 },
} as const;
