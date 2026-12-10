import type {
  AskEvent,
  AskRequest,
  EngineStatus,
  RightLaneChange,
  RightLaneData,
  RightLanePort,
} from "$domain/rightlane";
import { cannedAnswer } from "./answers";
import { sampleData } from "./data";

const KEY = "rightlane-prototype-v1";

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException("stopped", "AbortError"));
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new DOMException("stopped", "AbortError"));
      },
      { once: true },
    );
  });

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * The prototype's stand-in for Right Lane's native owner: sample records,
 * kept in this browser's local storage, and canned answers that stream in
 * the way a real engine's would.
 */
export class MockPort implements RightLanePort {
  /** Set by the guide to show what a plan limit looks like. */
  limitChatgpt = false;
  #data: RightLaneData | null = null;
  #saving: ReturnType<typeof setTimeout> | undefined;

  constructor(private now: () => number = () => Date.now()) {}

  async load(): Promise<RightLaneData> {
    const saved = storage()?.getItem(KEY);
    if (saved) {
      try {
        this.#data = JSON.parse(saved) as RightLaneData;
        return structuredClone(this.#data);
      } catch {
        storage()?.removeItem(KEY);
      }
    }
    this.#data = sampleData(this.now());
    return structuredClone(this.#data);
  }

  /** The store keeps the live copy; this one mirrors it for the next visit. */
  mirror(data: RightLaneData) {
    clearTimeout(this.#saving);
    this.#saving = setTimeout(() => {
      try {
        storage()?.setItem(KEY, JSON.stringify(data));
      } catch {
        // Storage is a convenience here; the demo works without it.
      }
    }, 300);
  }

  async write(_change: RightLaneChange): Promise<void> {}

  reset() {
    storage()?.removeItem(KEY);
  }

  async engines(): Promise<EngineStatus[]> {
    return [
      { engine: "claude", ready: true, plan: "Max" },
      { engine: "chatgpt", ready: true, plan: "Plus" },
    ];
  }

  async *ask(request: AskRequest, signal: AbortSignal): AsyncIterable<AskEvent> {
    await wait(request.engine === "claude" ? 700 : 900, signal);
    if (request.engine === "chatgpt" && this.limitChatgpt) {
      yield { kind: "failed", failure: "limit" };
      return;
    }
    const answer = cannedAnswer(request.engine, request.question, request.prompt, request.topic);
    const pieces = answer.text.match(/\S+\s*/gu) ?? [];
    for (let at = 0; at < pieces.length; at += 3) {
      await wait(28 + ((at * 7) % 30), signal);
      yield { kind: "text", text: pieces.slice(at, at + 3).join("") };
    }
    if (answer.remember) yield { kind: "remember", text: answer.remember };
    yield { kind: "done" };
  }
}
