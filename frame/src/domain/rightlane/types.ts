/**
 * Right Lane's records. Everything here is a resource the person owns and can
 * read as Markdown in the Bank; none of it is browser authority. The shapes are
 * display-and-intent types for the interface: a native implementation maps
 * them onto files and its own store, and the prototype keeps them in memory.
 */

/** The local apps Right Lane can ask, each signed in with the person's own plan. */
export type Engine = "claude" | "chatgpt";
export type EngineChoice = Engine | "both";

type Hue = "sky" | "mint" | "lemon" | "peach" | "rose" | "lilac";

/** One line of work. New captures and comments join the current lane. */
export interface Lane {
  id: string;
  name: string;
  hue: Hue;
  /** The next step the person last named for this lane. */
  next: string;
}

export interface SourceRef {
  url: string;
  title: string;
  host: string;
}

/**
 * A quote found again by its words, not by a position: the passage plus a few
 * words either side, so a page that shifts or changes still resolves it.
 */
export interface QuoteAnchor {
  exact: string;
  prefix: string;
  suffix: string;
}

type Author = "me" | Engine;

export interface ThreadMessage {
  id: string;
  author: Author;
  text: string;
  at: number;
  /** Set on the person's message when it was a question, naming who was asked. */
  asked?: EngineChoice;
  /** The answer is still arriving. */
  streaming?: boolean;
  /** Why an answer could not arrive; the message keeps a retry. */
  failure?: EngineFailure;
  /** Exactly what left the laptop for this question. */
  sent?: string;
}

export type EngineFailure = "limit" | "missing" | "signed_out" | "stopped";

/** A comment thread beside one quote, or beside the whole document. */
export interface MarginCard {
  id: string;
  source: SourceRef;
  lane: string;
  quote: QuoteAnchor | null;
  messages: ThreadMessage[];
  createdAt: number;
  /** Facts an answer offered to the Brief. */
  offers: RememberOffer[];
  /** The task this card became, if any. */
  task?: string;
}

export type BriefSection = "about" | "people" | "projects" | "glossary" | "decisions";

export interface BriefEntry {
  id: string;
  section: BriefSection;
  text: string;
  at: number;
  /** Where it was learned, so a fact can be traced back. */
  from?: string;
}

interface RememberOffer {
  id: string;
  text: string;
  section: BriefSection;
  state: "offered" | "added" | "dismissed";
}

export type BankFolder = "inbox" | "sources" | "lanes" | "me" | "plays" | "daily";

export interface BankNote {
  id: string;
  folder: BankFolder;
  title: string;
  /** Markdown, exactly as the file holds it. */
  body: string;
  at: number;
  lane?: string;
  source?: SourceRef;
}

type CaughtKind = "thought" | "task" | "decision" | "promise" | "question";

/** How a caught line was read, shown back before it is saved. */
export interface CatchReading {
  kind: CaughtKind;
  title: string;
  /** "Fri", "tomorrow", "Dec 14": as the person wrote it. */
  due?: string;
  /** For a promise: who it is owed to. */
  to?: string;
}

export interface CatchContext {
  lane: string;
  source?: SourceRef;
  selection?: string;
}

export interface Task {
  id: string;
  title: string;
  lane?: string;
  due?: string;
  /** A promise is owed to someone. */
  to?: string;
  done: boolean;
  at: number;
  source?: SourceRef;
  /** Something breaks if it does not happen today. */
  mustToday?: boolean;
  /** A start small enough to do in two minutes. */
  firstStep?: string;
}

export type PageKind = "article" | "doc" | "video" | "chat" | "issue";

export interface Tab {
  id: string;
  lane: string;
  source: SourceRef;
  kind: PageKind;
  /** How far down the page the person was, 0 to 1. */
  read: number;
}

/** Tabs set aside with a note to future self. */
export interface ParkedSet {
  id: string;
  lane: string;
  tabs: Tab[];
  note: string;
  at: number;
}

/** One step on the Trail: a local record of what was read and done. */
export interface TrailStep {
  at: number;
  lane: string;
  source?: SourceRef;
  /** "Asked Claude about discount depth", "Read to section 4". */
  did: string;
}

export type EchoKind = "comment" | "task" | "promise" | "decision" | "note" | "page";

/** Something from the Bank related to what is in front of the person. */
export interface EchoItem {
  id: string;
  kind: EchoKind;
  title: string;
  snippet: string;
  /** Why it is shown, in a few words: "same page", "mentions Acme". */
  reason: string;
  at: number;
  score: number;
  /** The page it belongs to, when it has one. */
  url?: string;
  lane?: string;
}

/** A saved question that fires with one key. */
export interface Play {
  id: string;
  name: string;
  prompt: string;
  /** What the play reads: the quote, the whole page, the lane, or the Bank. */
  reads: "quote" | "page" | "lane" | "bank";
}

export interface RightLaneData {
  lanes: Lane[];
  tabs: Tab[];
  cards: MarginCard[];
  notes: BankNote[];
  brief: BriefEntry[];
  tasks: Task[];
  parked: ParkedSet[];
  trail: TrailStep[];
  plays: Play[];
  /** Hidden echoes, by item id: "not related" teaches the ranking. */
  muted: string[];
}
