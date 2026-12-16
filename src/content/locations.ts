export type LocationId = "forecourt" | "headquarters" | "archive";

export const locations: Record<LocationId, { name: string; line: string; number?: string }> = {
  forecourt: { name: "The Forecourt", line: "You may walk on it." },
  headquarters: { name: "Main Headquarters", line: "Welcome. There is nothing you need to do.", number: "01 / 06" },
  archive: { name: "The Archive", line: "It was one time." },
};
