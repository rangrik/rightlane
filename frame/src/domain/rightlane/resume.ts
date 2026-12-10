import type { RightLaneData, SourceRef, Tab, Task } from "./types";
import { cover, wordSet } from "./words";

export interface Resume {
  lane: string;
  /** The last thing done, in a sentence: "You asked Claude about discount depth". */
  last: string;
  lastAt: number;
  source?: SourceRef;
  /** The next step the person named, or the best guess at it. */
  next: string;
  open: string[];
  tabs: Tab[];
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Where the person was in `lane`, from the local Trail alone. No model call:
 * the card must appear even offline or at a plan limit.
 */
export function whereWasI(data: RightLaneData, lane: string): Resume | null {
  const steps = data.trail.filter((step) => step.lane === lane);
  const last = steps.at(-1);
  if (!last) return null;
  const laneRecord = data.lanes.find((item) => item.id === lane);
  const unanswered = data.cards.filter(
    (card) =>
      card.lane === lane &&
      card.messages.at(-1)?.author === "me" &&
      card.messages.at(-1)?.asked !== undefined,
  ).length;
  const failed = data.cards.filter(
    (card) => card.lane === lane && card.messages.some((message) => message.failure),
  ).length;
  const parked = data.parked.filter((set) => set.lane === lane);
  const due = data.tasks.filter((task) => task.lane === lane && !task.done && task.due === "Today");
  const open: string[] = [];
  if (unanswered + failed)
    open.push(plural(unanswered + failed, "unanswered question", "unanswered questions"));
  if (parked.length)
    open.push(
      plural(
        parked.reduce((n, set) => n + set.tabs.length, 0),
        "parked tab",
        "parked tabs",
      ),
    );
  if (due.length) open.push(plural(due.length, "task due today", "tasks due today"));
  return {
    lane,
    last: last.did,
    lastAt: last.at,
    source: last.source,
    next: parked.at(-1)?.note || laneRecord?.next || "Pick up where the last page left off",
    open,
    tabs: data.tabs.filter((tab) => tab.lane === lane),
  };
}

/**
 * A first guess at the parking note, so leaving costs one key: an open
 * question first, then the step the person named, then where reading stopped.
 */
export function guessNext(data: RightLaneData, lane: string): string {
  const question = [...data.cards].reverse().find((card) => {
    const last = card.messages.at(-1);
    return card.lane === lane && last?.author === "me" && last.asked !== undefined;
  });
  if (question) return `Get an answer to: ${question.messages.at(-1)?.text}`;
  const named = data.lanes.find((item) => item.id === lane)?.next;
  if (named) return named;
  const reading = data.tabs.find((tab) => tab.lane === lane && tab.read > 0.05 && tab.read < 0.95);
  if (reading)
    return `Keep reading ${reading.source.title} from ${Math.round(reading.read * 100)}%`;
  return "";
}

export interface BareMinimum {
  must: Task[];
  later: Task[];
}

const DUE_ORDER = ["Today", "Tonight", "EOD", "Tomorrow"];
/** Due words that mean the day breaks without it. */
const TODAY = ["Today", "Tonight", "EOD"];

/**
 * The local fallback for Rough day's triage: up to three things that break if
 * they do not happen today (marked so, or due today), promises first. The rest
 * is shown as able to wait. Nothing is moved.
 */
export function bareMinimum(tasks: readonly Task[], limit = 3): BareMinimum {
  const open = tasks.filter((task) => !task.done);
  const breaksToday = (task: Task) => !!task.mustToday || TODAY.includes(task.due ?? "");
  const rank = (task: Task) => {
    const due = DUE_ORDER.indexOf(task.due ?? "");
    return (task.mustToday ? 0 : 100) + (task.to ? 0 : 10) + (due === -1 ? 9 : due);
  };
  const ranked = [...open].sort((a, b) => rank(a) - rank(b));
  const must = ranked.filter(breaksToday).slice(0, limit);
  return { must, later: ranked.filter((task) => !must.includes(task)) };
}

/** An earlier answer to nearly the same question, so it need not be asked twice. */
export function earlierAnswer(
  data: RightLaneData,
  question: string,
): { card: string; question: string; answer: string; at: number } | null {
  const asked = wordSet(question);
  if (asked.size < 2) return null;
  let best: { card: string; question: string; answer: string; at: number } | null = null;
  let bestFit = 0;
  for (const card of data.cards) {
    for (const [index, message] of card.messages.entries()) {
      if (message.author !== "me" || !message.asked) continue;
      const reply = card.messages.slice(index + 1).find((next) => next.author !== "me");
      if (!reply || reply.streaming || reply.failure) continue;
      // Most of the new question is in the old one, and at least two words are shared.
      const fit = cover(asked, wordSet(message.text));
      if (fit * asked.size >= 2 && fit >= 0.6 && fit > bestFit) {
        bestFit = fit;
        best = { card: card.id, question: message.text, answer: reply.text, at: message.at };
      }
    }
  }
  return best;
}

/**
 * A first step small enough to start on a bad day. The local fallback for
 * when no engine is reachable; an engine may offer a better one.
 */
export function tinyStep(task: Task): string {
  if (task.firstStep) return task.firstStep;
  if (task.to) return `Open a message to ${task.to} and write only the first line.`;
  if (task.source) return `Open “${task.source.title}” and read just the first paragraph.`;
  const verb = task.title.split(/\s+/u)[0]?.toLowerCase() ?? "";
  if (["write", "draft", "outline"].includes(verb))
    return "Write one rough sentence. It does not have to be good.";
  if (["reply", "send", "email", "message"].includes(verb))
    return "Open the thread and write the first line of the reply.";
  if (["renew", "pay", "book", "order"].includes(verb))
    return "Open the account page and find the button. Stop there if you need to.";
  return `Spend two minutes on “${task.title}”, then decide whether to keep going.`;
}
