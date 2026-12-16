export type Doc = {
  title: string;
  /** Plain paragraphs. */
  body?: string[];
  /** Two-column listing. */
  rows?: [string, string][];
  footer?: string;
};

export const documents: Record<string, Doc> = {
  directory: {
    title: "Directory",
    rows: [
      ["Main Headquarters", "You are here"],
      ["Department of Doing Nothing", "Fully staffed, unavailable"],
      ["Research and Development", "Awaiting a question"],
      ["Product Gallery", "Between products"],
      ["Recreation Grounds", "Resting"],
      ["Restricted Facilities", "Not listed"],
      ["The Archive", "We don't have an archive"],
    ],
    footer: "Departments open as they become unavoidable.",
  },
  plinth: {
    title: "To everything we have achieved",
    body: [
      "Commissioned in 1986 and unveiled to the public in 1991, when the sheet was removed and the sculptor explained that the sheet had been the difficult part.",
      "Visitors are asked not to climb on the statue.",
    ],
    footer: "Its shadow is original.",
  },
  report: {
    title: "Incident report, 4 March 1991",
    body: [
      "At 10:42 a member of staff, whose name has been withheld at the request of their family, did something.",
      "It was finished before anyone could reach them. Witnesses describe it as useful. Two colleagues were sent home and one asked whether there would be more.",
      "The result has been sealed in this room. The wall was built the same afternoon, which the committee notes was itself something, and which has been entered as a second incident.",
      "The portrait outside was hung to cover the mechanism. It must never be straightened.",
    ],
    footer: "Days since last incident: 0",
  },
};

export const history: { year: string; text: string }[] = [
  { year: "1974", text: "Founded. No reason was given." },
  { year: "1981", text: "First product considered." },
  { year: "1991", text: "Nothing happened in March." },
  { year: "2003", text: "Record year. It was not recorded." },
  { year: "2012", text: "Rebranded, from Nothing to NOTHING." },
];
