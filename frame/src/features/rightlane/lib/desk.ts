import type { Play } from "$domain/rightlane";

/** A Desk tool: a saved question about the draft, run on the person's plan. */
export interface DeskTool extends Play {
  /** One line under the tool's name. */
  about: string;
  group: "write" | "think";
}

export const DESK_TOOLS: DeskTool[] = [
  {
    id: "shape",
    name: "Shape",
    about: "Turn a ramble into an outline",
    group: "write",
    reads: "page",
    prompt:
      "Turn my draft into a clear outline: the point first, then the supporting parts in order. Keep my words where you can. No new claims.",
  },
  {
    id: "sharpen",
    name: "Sharpen",
    about: "Tighter, same voice",
    group: "write",
    reads: "page",
    prompt:
      "Make this tighter and clearer. Keep my voice and my claims. Return only the rewrite, then one line on what you cut.",
  },
  {
    id: "question",
    name: "Question me",
    about: "Three questions to think it through",
    group: "think",
    reads: "page",
    prompt:
      "Ask me three questions that would help me think this through. One line each. Do not answer them.",
  },
  {
    id: "decide",
    name: "Decide",
    about: "Options, costs, a pick",
    group: "think",
    reads: "page",
    prompt:
      "Lay out the decision hiding in this note: the options, what each costs, and which you would pick and why. Keep it short.",
  },
  {
    id: "untangle",
    name: "Untangle",
    about: "One five-minute next step",
    group: "think",
    reads: "page",
    prompt:
      "I'm stuck. From this note, give me one next step I can do in five minutes, then the two after it. Nothing else.",
  },
];

/** Who reads the draft before anyone real does. */
export const REVIEWERS = [
  { id: "maya", name: "Maya", about: "Your manager: wants the point in line one" },
  { id: "customer", name: "A skeptical customer", about: "Has seen every pricing trick" },
  { id: "newcomer", name: "Someone new", about: "Doesn't know your words" },
] as const;

export function reviewPlay(reviewer: (typeof REVIEWERS)[number]): Play {
  return {
    id: `check-${reviewer.id}`,
    name: `Check as ${reviewer.name}`,
    reads: "page",
    prompt: `Read this draft as ${reviewer.name} (${reviewer.about.toLowerCase()}). What would they push back on or not understand? Three points at most, each with the line it is about.`,
  };
}
