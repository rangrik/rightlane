import { readCatch } from "./capture";
import type { AskEvent, EngineStatus, RightLaneChange, RightLanePort } from "./port";
import { buildPrompt } from "./prompt";
import { engineName } from "./names";
import { guessNext } from "./resume";
import type {
  BankNote,
  BriefEntry,
  BriefSection,
  CatchContext,
  CatchReading,
  Engine,
  EngineChoice,
  Lane,
  MarginCard,
  ParkedSet,
  Play,
  QuoteAnchor,
  RightLaneData,
  SourceRef,
  Tab,
  Task,
  ThreadMessage,
} from "./types";

const empty = (): RightLaneData => ({
  lanes: [],
  tabs: [],
  cards: [],
  notes: [],
  brief: [],
  tasks: [],
  parked: [],
  trail: [],
  plays: [],
  muted: [],
});

let counter = 0;
export function newId(prefix: string): string {
  counter += 1;
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}${counter.toString(36)}${random}`;
}

export interface FocusRound {
  lane: string;
  startedAt: number;
  minutes: number;
}

export interface AskOptions {
  play?: Play;
  /** Send the full document as well as the quote. */
  page?: string;
  /** Hint for the prototype's canned answers. */
  topic?: string;
}

/** Where a caught line went, so the toast can say it and undo it. */
export interface Caught {
  reading: CatchReading;
  where: string;
  undo: () => void;
}

/**
 * Right Lane's state for one window: the person's records plus the few
 * choices that belong to this session (current lane, Rough day, engine).
 * Every change is written through the port; the records shown here are the
 * person's, not a cache that can claim success on its own.
 */
export class RightLane {
  data: RightLaneData = $state(empty());
  ready = $state(false);
  lane = $state("");
  roughDay = $state(false);
  engine: EngineChoice = $state("claude");
  engines: EngineStatus[] = $state([]);
  /** A write the owner refused, for the shell to report. */
  fault = $state<string | null>(null);
  /** The running focus round, if any: Rough day checks in when it ends. */
  focus = $state<FocusRound | null>(null);

  #port: RightLanePort;
  #now: () => number;
  /** Answers still arriving, by message id, so Stop can end them. */
  #streams: Record<string, AbortController> = {};

  constructor(port: RightLanePort, now: () => number = () => Date.now()) {
    this.#port = port;
    this.#now = now;
  }

  now() {
    return this.#now();
  }

  async start() {
    const [data, engines] = await Promise.all([this.#port.load(), this.#port.engines()]);
    this.data = data;
    this.engines = engines;
    this.lane ||= data.lanes[0]?.id ?? "";
    this.ready = true;
  }

  get currentLane(): Lane | undefined {
    return this.data.lanes.find((lane) => lane.id === this.lane);
  }

  laneOf(id: string | undefined) {
    return this.data.lanes.find((lane) => lane.id === id);
  }

  #write(change: RightLaneChange) {
    // Snapshot: the port must not hold a live reactive proxy.
    this.#port.write($state.snapshot(change) as RightLaneChange).catch(() => {
      this.fault = "A change could not be saved. It is still on screen; try again.";
    });
  }

  // Lanes and the trail ------------------------------------------------------

  switchLane(id: string) {
    if (!this.laneOf(id)) return;
    this.lane = id;
  }

  setNext(lane: string, next: string) {
    const record = this.laneOf(lane);
    if (!record) return;
    record.next = next;
    this.#write({ kind: "lane", lane: record });
  }

  note(did: string, source?: SourceRef, lane = this.lane) {
    const step = { at: this.now(), lane, did, ...(source ? { source } : {}) };
    this.data.trail.push(step);
    this.#write({ kind: "trail", step });
  }

  // Tabs and parking --------------------------------------------------------

  tabsIn(lane: string) {
    return this.data.tabs.filter((tab) => tab.lane === lane);
  }

  openTab(tab: Tab) {
    if (!this.data.tabs.some((open) => open.id === tab.id)) this.data.tabs.push(tab);
    this.#write({ kind: "tabs", tabs: this.data.tabs });
  }

  closeTab(id: string) {
    this.data.tabs = this.data.tabs.filter((tab) => tab.id !== id);
    this.#write({ kind: "tabs", tabs: this.data.tabs });
  }

  setRead(id: string, read: number) {
    const tab = this.data.tabs.find((open) => open.id === id);
    if (tab) tab.read = Math.max(0, Math.min(1, read));
  }

  guessNext(lane = this.lane) {
    return guessNext(this.data, lane);
  }

  /** Sets the lane's open tabs aside with a note, and closes them. */
  park(note: string, tabs: Tab[] = this.tabsIn(this.lane), lane = this.lane): ParkedSet | null {
    if (!tabs.length) return null;
    const set: ParkedSet = {
      id: newId("park"),
      lane,
      tabs: $state.snapshot(tabs) as Tab[],
      note: note.trim(),
      at: this.now(),
    };
    this.data.parked.push(set);
    const ids = tabs.map((tab) => tab.id);
    this.data.tabs = this.data.tabs.filter((tab) => !ids.includes(tab.id));
    if (set.note) this.setNext(lane, set.note);
    this.note(`Parked ${tabs.length} ${tabs.length === 1 ? "tab" : "tabs"}`, undefined, lane);
    this.#write({ kind: "parked", set });
    this.#write({ kind: "tabs", tabs: this.data.tabs });
    return set;
  }

  /** Brings a parked set back, each tab where it was left. */
  unpark(id: string): Tab[] {
    const set = this.data.parked.find((parked) => parked.id === id);
    if (!set) return [];
    this.data.parked = this.data.parked.filter((parked) => parked.id !== id);
    for (const tab of set.tabs) this.openTab(tab);
    this.#write({ kind: "unparked", id });
    return set.tabs;
  }

  // Margin ------------------------------------------------------------------

  cardsFor(url: string) {
    return this.data.cards.filter((card) => card.source.url === url);
  }

  #card(id: string) {
    return this.data.cards.find((card) => card.id === id);
  }

  #newCard(source: SourceRef, quote: QuoteAnchor | null): MarginCard {
    const card: MarginCard = {
      id: newId("card"),
      source,
      lane: this.lane,
      quote,
      messages: [],
      createdAt: this.now(),
      offers: [],
    };
    this.data.cards.push(card);
    return this.#card(card.id) ?? card;
  }

  /** A note to self beside a quote, or beside the whole page. */
  comment(source: SourceRef, quote: QuoteAnchor | null, text: string, cardId?: string) {
    const body = text.trim();
    if (!body) return null;
    const card = (cardId && this.#card(cardId)) || this.#newCard(source, quote);
    card.messages.push({ id: newId("msg"), author: "me", text: body, at: this.now() });
    this.note(`Noted on ${source.title}`, source);
    this.#write({ kind: "card", card });
    return card.id;
  }

  /** Asks one or both engines; answers stream into the card. */
  ask(
    source: SourceRef,
    quote: QuoteAnchor | null,
    question: string,
    choice: EngineChoice = this.engine,
    options: AskOptions = {},
    cardId?: string,
  ) {
    const words = question.trim();
    if (!words && !options.play) return null;
    const card = (cardId && this.#card(cardId)) || this.#newCard(source, quote);
    const thread = card.messages
      .filter((message) => !message.streaming && !message.failure)
      .map((message) => ({
        who: message.author === "me" ? "Me" : engineName(message.author),
        text: message.text,
      }));
    const prompt = buildPrompt({
      brief: this.data.brief,
      lane: this.laneOf(card.lane),
      source,
      quote: card.quote,
      page: options.page,
      thread,
      question: words,
      play: options.play,
    });
    card.messages.push({
      id: newId("msg"),
      author: "me",
      text: options.play ? `${options.play.name}${words ? `: ${words}` : ""}` : words,
      at: this.now(),
      asked: choice,
      sent: prompt,
    });
    const engines: Engine[] = choice === "both" ? ["claude", "chatgpt"] : [choice];
    for (const engine of engines) {
      const message: ThreadMessage = {
        id: newId("msg"),
        author: engine,
        text: "",
        at: this.now(),
        streaming: true,
      };
      card.messages.push(message);
      void this.#stream(card.id, message.id, {
        engine,
        prompt,
        question: words,
        topic: options.topic ?? options.play?.id,
      });
    }
    this.note(
      `Asked ${choice === "both" ? "Claude and ChatGPT" : engineName(choice)}: ${words || options.play?.name}`,
      source,
    );
    this.#write({ kind: "card", card });
    return card.id;
  }

  async #stream(
    cardId: string,
    messageId: string,
    request: { engine: Engine; prompt: string; question: string; topic?: string },
  ) {
    const controller = new AbortController();
    this.#streams[messageId] = controller;
    const target = () => this.#card(cardId)?.messages.find((message) => message.id === messageId);
    try {
      for await (const event of this.#port.ask(
        request,
        controller.signal,
      ) as AsyncIterable<AskEvent>) {
        const message = target();
        if (!message) break;
        if (event.kind === "text") message.text += event.text;
        else if (event.kind === "remember") this.#offer(cardId, event.text);
        else if (event.kind === "failed") message.failure = event.failure;
        else if (event.kind === "done") break;
      }
    } catch {
      const message = target();
      if (message) message.failure = controller.signal.aborted ? "stopped" : "missing";
    } finally {
      delete this.#streams[messageId];
      const message = target();
      if (message) {
        message.streaming = false;
        if (controller.signal.aborted && !message.failure) message.failure = "stopped";
      }
      const card = this.#card(cardId);
      if (card) this.#write({ kind: "card", card });
    }
  }

  stop(messageId: string) {
    this.#streams[messageId]?.abort();
  }

  /** Asks the same question again, of the same or the other engine. */
  retry(cardId: string, messageId: string, engine?: Engine) {
    const card = this.#card(cardId);
    const index = card?.messages.findIndex((message) => message.id === messageId) ?? -1;
    const failed = card?.messages[index];
    if (!card || !failed || failed.author === "me") return;
    const asked = [...card.messages.slice(0, index)]
      .reverse()
      .find((message) => message.author === "me");
    if (!asked?.sent) return;
    const next: Engine = engine ?? failed.author;
    card.messages.splice(index, 1, {
      id: newId("msg"),
      author: next,
      text: "",
      at: this.now(),
      streaming: true,
    });
    const replacement = card.messages[index];
    if (replacement)
      void this.#stream(cardId, replacement.id, {
        engine: next,
        prompt: asked.sent,
        question: asked.text,
      });
  }

  #offer(cardId: string, text: string) {
    const card = this.#card(cardId);
    if (!card || card.offers.some((offer) => offer.text === text)) return;
    const section: BriefSection = /^decided|we decided|decision/iu.test(text)
      ? "decisions"
      : /\b(?:owns|leads|manager|works on|is the)\b/iu.test(text)
        ? "people"
        : /\bprefer|like|want answers\b/iu.test(text)
          ? "about"
          : "projects";
    card.offers.push({ id: newId("offer"), text, section, state: "offered" });
  }

  answerOffer(cardId: string, offerId: string, accept: boolean) {
    const card = this.#card(cardId);
    const offer = card?.offers.find((item) => item.id === offerId);
    if (!card || !offer) return;
    offer.state = accept ? "added" : "dismissed";
    if (accept) this.addBrief(offer.section, offer.text, card.source.title);
    this.#write({ kind: "card", card });
  }

  cardToTask(cardId: string) {
    const card = this.#card(cardId);
    if (!card || card.task) return null;
    const mine = card.messages.find((message) => message.author === "me");
    const title = mine?.text ?? card.quote?.exact ?? card.source.title;
    const task: Task = {
      id: newId("task"),
      title: title.length > 90 ? `${title.slice(0, 89)}…` : title,
      lane: card.lane,
      done: false,
      at: this.now(),
      source: card.source,
    };
    this.data.tasks.push(task);
    card.task = task.id;
    this.#write({ kind: "task", task });
    this.#write({ kind: "card", card });
    return task;
  }

  removeCard(cardId: string) {
    this.data.cards = this.data.cards.filter((card) => card.id !== cardId);
  }

  // Catch ---------------------------------------------------------------------

  read(line: string) {
    return readCatch(line);
  }

  /** Saves a caught line where its reading says it belongs. */
  catch(line: string, context: CatchContext): Caught | null {
    const reading = readCatch(line);
    if (!reading) return null;
    const lane = this.laneOf(context.lane);
    const from = context.source?.title;
    if (reading.kind === "decision") {
      const entry = this.addBrief("decisions", reading.title, from ?? lane?.name);
      return {
        reading,
        where: "Decisions log",
        undo: () => this.removeBrief(entry.id),
      };
    }
    if (reading.kind === "task" || reading.kind === "promise") {
      const task: Task = {
        id: newId("task"),
        title: reading.title,
        lane: context.lane,
        done: false,
        at: this.now(),
        ...(reading.due ? { due: reading.due } : {}),
        ...(reading.to ? { to: reading.to } : {}),
        ...(context.source ? { source: context.source } : {}),
      };
      this.data.tasks.push(task);
      this.#write({ kind: "task", task });
      return {
        reading,
        where: reading.kind === "promise" ? "Tasks, as a promise" : "Tasks",
        undo: () => (this.data.tasks = this.data.tasks.filter((item) => item.id !== task.id)),
      };
    }
    const quote = context.selection ? `\n\n> ${context.selection}` : "";
    const where = context.source ? `\n\nFrom [${context.source.title}](${context.source.url})` : "";
    const note: BankNote = {
      id: newId("note"),
      folder: "inbox",
      title: reading.title.length > 70 ? `${reading.title.slice(0, 69)}…` : reading.title,
      body: `${reading.title}${quote}${where}`,
      at: this.now(),
      lane: context.lane,
      ...(context.source ? { source: context.source } : {}),
    };
    this.data.notes.push(note);
    this.#write({ kind: "note", note });
    return {
      reading,
      where: "Inbox",
      undo: () => (this.data.notes = this.data.notes.filter((item) => item.id !== note.id)),
    };
  }

  // Focus rounds --------------------------------------------------------------

  startFocus(minutes = 25) {
    this.focus = { lane: this.lane, startedAt: this.now(), minutes };
    this.note(`Started a ${minutes}-minute focus round`);
  }

  endFocus() {
    this.focus = null;
  }

  // Tasks ---------------------------------------------------------------------

  completeTask(id: string, done = true) {
    const task = this.data.tasks.find((item) => item.id === id);
    if (!task) return;
    task.done = done;
    this.#write({ kind: "task", task });
  }

  updateTask(id: string, patch: Partial<Omit<Task, "id">>) {
    const task = this.data.tasks.find((item) => item.id === id);
    if (!task) return;
    Object.assign(task, patch);
    this.#write({ kind: "task", task });
  }

  // Brief and notes -----------------------------------------------------------

  addBrief(section: BriefSection, text: string, from?: string): BriefEntry {
    const entry: BriefEntry = {
      id: newId("brief"),
      section,
      text: text.trim(),
      at: this.now(),
      ...(from ? { from } : {}),
    };
    this.data.brief.push(entry);
    this.#write({ kind: "brief", entry });
    return entry;
  }

  editBrief(id: string, text: string) {
    const entry = this.data.brief.find((item) => item.id === id);
    if (!entry) return;
    entry.text = text;
    this.#write({ kind: "brief", entry });
  }

  removeBrief(id: string) {
    this.data.brief = this.data.brief.filter((entry) => entry.id !== id);
  }

  saveNote(note: BankNote) {
    const existing = this.data.notes.find((item) => item.id === note.id);
    if (existing) Object.assign(existing, note);
    else this.data.notes.push(note);
    this.#write({ kind: "note", note });
  }

  mute(id: string) {
    if (!this.data.muted.includes(id)) this.data.muted.push(id);
    this.#write({ kind: "muted", id });
  }
}
