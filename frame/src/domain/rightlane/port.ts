import type {
  BankNote,
  BriefEntry,
  Engine,
  EngineFailure,
  Lane,
  MarginCard,
  ParkedSet,
  RightLaneData,
  Tab,
  Task,
  TrailStep,
} from "./types";

/** One change to the person's records, for the owner to write down. */
export type RightLaneChange =
  | { kind: "card"; card: MarginCard }
  | { kind: "note"; note: BankNote }
  | { kind: "brief"; entry: BriefEntry }
  | { kind: "task"; task: Task }
  | { kind: "parked"; set: ParkedSet }
  | { kind: "unparked"; id: string }
  | { kind: "lane"; lane: Lane }
  | { kind: "tabs"; tabs: Tab[] }
  | { kind: "trail"; step: TrailStep }
  | { kind: "muted"; id: string };

/** A question for one engine, with everything that will leave the laptop. */
export interface AskRequest {
  engine: Engine;
  /** The exact prompt, as "See what was sent" shows it. */
  prompt: string;
  /** The person's own words, for engines that keep a short title. */
  question: string;
  /** A hint the fixtures use to pick a canned answer; a real engine ignores it. */
  topic?: string;
}

export type AskEvent =
  | { kind: "text"; text: string }
  | { kind: "remember"; text: string }
  | { kind: "failed"; failure: EngineFailure }
  | { kind: "done" };

export interface EngineStatus {
  engine: Engine;
  /** The command-line app is installed and signed in. */
  ready: boolean;
  /** The account's own name for its plan, when the app says it. */
  plan?: string;
}

/**
 * What Right Lane needs from its owner. The prototype answers from fixtures;
 * the app answers through Rust commands that write the Bank's files and run
 * the signed-in `claude` and `codex` apps with their tools switched off.
 */
export interface RightLanePort {
  load(): Promise<RightLaneData>;
  /** Writes one change. Resolves once it is durable; rejects if it is not. */
  write(change: RightLaneChange): Promise<void>;
  /** Streams one answer. Stopping the signal stops the engine. */
  ask(request: AskRequest, signal: AbortSignal): AsyncIterable<AskEvent>;
  engines(): Promise<EngineStatus[]>;
}
