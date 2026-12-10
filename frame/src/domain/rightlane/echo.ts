import type { EchoItem, EchoKind, RightLaneData } from "./types";
import { shared, wordSet } from "./words";

/** What is in front of the person: a page, a note or a draft paragraph. */
export interface EchoContext {
  url?: string;
  title: string;
  /** Headings, the selection or the paragraph being written. */
  text: string;
  lane: string;
}

/** Earlier comments on the same page lead, then what is owed, then decisions. */
const WEIGHT: Record<EchoKind, number> = {
  comment: 1,
  promise: 0.95,
  task: 0.9,
  decision: 0.85,
  note: 0.7,
  page: 0.5,
};
/** Below this, Echo says nothing: silence is the default. */
const QUIET = 0.34;
const DAY = 86_400_000;

interface Candidate {
  id: string;
  kind: EchoKind;
  title: string;
  snippet: string;
  at: number;
  lane?: string;
  url?: string;
  text: string;
}

function clip(text: string, max = 110) {
  const flat = text.replace(/\s+/gu, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}

function candidates(data: RightLaneData): Candidate[] {
  const out: Candidate[] = [];
  for (const card of data.cards) {
    const mine = card.messages.find((message) => message.author === "me");
    out.push({
      id: card.id,
      kind: "comment",
      title: card.source.title,
      snippet: clip(mine?.text ?? card.quote?.exact ?? ""),
      at: card.createdAt,
      lane: card.lane,
      url: card.source.url,
      text: `${card.quote?.exact ?? ""} ${card.messages.map((message) => message.text).join(" ")}`,
    });
  }
  for (const task of data.tasks) {
    if (task.done) continue;
    out.push({
      id: task.id,
      kind: task.to ? "promise" : "task",
      title: task.title,
      snippet: task.to
        ? `Owed to ${task.to}${task.due ? `, ${task.due}` : ""}`
        : (task.due ?? "Open"),
      at: task.at,
      lane: task.lane,
      url: task.source?.url,
      text: task.title,
    });
  }
  for (const entry of data.brief) {
    if (entry.section !== "decisions") continue;
    out.push({
      id: entry.id,
      kind: "decision",
      title: clip(entry.text, 70),
      snippet: entry.from ? `Decided in ${entry.from}` : "In your Decisions log",
      at: entry.at,
      text: entry.text,
    });
  }
  for (const note of data.notes) {
    if (note.folder === "plays" || note.folder === "me") continue;
    out.push({
      id: note.id,
      kind: "note",
      title: note.title,
      snippet: clip(note.body.replace(/^#.*$/gmu, "").replace(/[>*_`#[\]-]/gu, " ")),
      at: note.at,
      lane: note.lane,
      url: note.source?.url,
      text: `${note.title} ${note.body}`,
    });
  }
  const seen = new Set<string>();
  for (const step of [...data.trail].reverse()) {
    if (!step.source || seen.has(step.source.url)) continue;
    seen.add(step.source.url);
    out.push({
      id: `trail:${step.source.url}`,
      kind: "page",
      title: step.source.title,
      snippet: `You read this ${step.source.host ? `on ${step.source.host}` : "before"}`,
      at: step.at,
      lane: step.lane,
      url: step.source.url,
      text: step.source.title,
    });
  }
  return out;
}

/**
 * Up to `limit` things from the Bank related to `context`, each with the
 * reason it is shown. Local and instant: no model call, so it keeps working
 * offline and when a plan limit is reached.
 */
export function echoes(
  context: EchoContext,
  data: RightLaneData,
  now: number,
  limit = 3,
): EchoItem[] {
  const here = wordSet(`${context.title} ${context.text}`);
  const laneName = data.lanes.find((lane) => lane.id === context.lane)?.name;
  const muted = new Set(data.muted);
  const ranked: EchoItem[] = [];
  for (const item of candidates(data)) {
    if (muted.has(item.id)) continue;
    const samePage = !!context.url && item.url === context.url;
    // The page itself is not news: only what the person did on it is.
    if (samePage && item.kind === "page") continue;
    let reason: string;
    let match: number;
    if (samePage) {
      match = 1;
      reason = item.kind === "comment" ? "Your note on this page" : "Linked to this page";
    } else {
      const words = shared(here, wordSet(item.text));
      if (!words.length) continue;
      match = Math.min(1, words.length / 3);
      reason = `Mentions “${words[0]}”`;
    }
    const sameLane = !!item.lane && item.lane === context.lane;
    if (sameLane && !samePage && laneName) reason += ` · ${laneName}`;
    const age = Math.max(0, now - item.at) / DAY;
    const fresh = 1 / (1 + age / 14);
    const score = WEIGHT[item.kind] * (0.6 * match + 0.25 * fresh + (sameLane ? 0.15 : 0));
    if (score < QUIET) continue;
    ranked.push({
      id: item.id,
      kind: item.kind,
      title: item.title,
      snippet: item.snippet,
      reason,
      at: item.at,
      score,
      ...(item.url ? { url: item.url } : {}),
      ...(item.lane ? { lane: item.lane } : {}),
    });
  }
  return ranked.sort((a, b) => b.score - a.score).slice(0, limit);
}
