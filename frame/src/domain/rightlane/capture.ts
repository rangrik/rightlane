import type { CatchReading } from "./types";

/**
 * Reading a caught line. Like the task composer, only a phrase at the very
 * end of the line is read as a date, so "Meet the Friday team" keeps its
 * Friday. A prefix the person typed on purpose ("Decided:", "Promise:") wins
 * over anything guessed.
 */

const WEEKDAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
  "mon",
  "tue",
  "tues",
  "wed",
  "thu",
  "thur",
  "thurs",
  "fri",
  "sat",
  "sun",
];
const MONTHS = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "sept",
  "oct",
  "nov",
  "dec",
];
const MONTH_NAMES = [
  "january",
  "february",
  "march",
  "april",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];
const RELATIVE = ["today", "tonight", "tomorrow", "this week", "next week", "eod", "end of day"];

const dayWord = `(?:${[...RELATIVE, ...WEEKDAYS].map((word) => word.replace(/ /gu, "\\s+")).join("|")})`;
const dateWord = `(?:(?:${MONTHS.join("|")})[a-z]*\\.?\\s+\\d{1,2})`;
/** "by Friday", "on Dec 14", "tomorrow", "next week": only at the end of the line. */
const DUE = new RegExp(`\\s+(?:(?:by|on|before|due)\\s+)?(${dayWord}|${dateWord})\\s*[.!]?$`, "iu");

const PREFIXES: ReadonlyArray<[RegExp, CatchReading["kind"]]> = [
  [/^(?:decided|decision)\s*[:-]\s*/iu, "decision"],
  [/^(?:promise|promised|owe)\s*[:-]\s*/iu, "promise"],
  [/^(?:todo|task|to do)\s*[:-]\s*/iu, "task"],
  [/^(?:q|question)\s*[:-]\s*/iu, "question"],
];

/** First words that make a line a promise without the prefix. */
const PROMISE_START = /^(?:i'll|i will|i promised|i owe|promised|promise|owe)\b/iu;

/** A name a promise is owed to: a capitalised word after a verb, not a date. */
function recipient(text: string): string | undefined {
  const words = text.split(/\s+/u).slice(1);
  for (const raw of words) {
    const word = raw.replace(/[^\p{L}'-]/gu, "");
    if (!/^\p{Lu}\p{Ll}+/u.test(word)) continue;
    const lower = word.toLowerCase();
    // Exact names only: "Maya" is a person, not May.
    if (WEEKDAYS.includes(lower) || MONTHS.includes(lower) || MONTH_NAMES.includes(lower)) continue;
    if (lower === "i" || lower === "i'll") continue;
    return word.replace(/'s$/u, "");
  }
  return undefined;
}

function tidy(text: string) {
  const trimmed = text.trim().replace(/\s+/gu, " ");
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/** Pretty form of a due phrase: "fri" → "Fri", "dec 14" → "Dec 14". */
function dueLabel(phrase: string) {
  return phrase
    .trim()
    .replace(/\s+/gu, " ")
    .replace(/^\p{Ll}/u, (letter) => letter.toUpperCase());
}

export function readCatch(line: string): CatchReading | null {
  let text = line.trim();
  if (!text) return null;
  let kind: CatchReading["kind"] | null = null;
  for (const [pattern, named] of PREFIXES) {
    if (pattern.test(text)) {
      kind = named;
      text = text.replace(pattern, "");
      break;
    }
  }
  if (!kind && PROMISE_START.test(text)) kind = "promise";

  let due: string | undefined;
  const match = DUE.exec(text);
  if (match?.[1] && match.index > 0) {
    due = dueLabel(match[1]);
    text = text.slice(0, match.index);
  }
  if (!text.trim()) return null;

  if (!kind) {
    if (due) kind = "task";
    else if (text.trim().endsWith("?")) kind = "question";
    else kind = "thought";
  }
  const reading: CatchReading = { kind, title: tidy(text) };
  if (due) reading.due = due;
  if (kind === "promise") {
    const to = recipient(text.replace(PROMISE_START, "x"));
    if (to) reading.to = to;
  }
  return reading;
}
