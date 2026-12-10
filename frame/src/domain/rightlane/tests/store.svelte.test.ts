import { describe, expect, it } from "vitest";
import type { AskEvent, AskRequest, RightLaneChange, RightLanePort } from "../port";
import { RightLane } from "../store.svelte";
import { ARTICLE, data, NOW } from "./fixtures";

class FakePort implements RightLanePort {
  writes: RightLaneChange[] = [];
  asked: AskRequest[] = [];
  answer: AskEvent[] = [
    { kind: "text", text: "Sample " },
    { kind: "text", text: "answer." },
    { kind: "done" },
  ];
  refuse = false;

  async load() {
    return data();
  }

  async write(change: RightLaneChange) {
    if (this.refuse) throw new Error("refused");
    this.writes.push(change);
  }

  async engines() {
    return [
      { engine: "claude" as const, ready: true },
      { engine: "chatgpt" as const, ready: true },
    ];
  }

  async *ask(request: AskRequest): AsyncIterable<AskEvent> {
    this.asked.push(request);
    for (const event of this.answer) yield event;
  }
}

async function started(port = new FakePort()) {
  const store = new RightLane(port, () => NOW);
  await store.start();
  return { store, port };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("RightLane store", () => {
  it("starts in the first lane", async () => {
    const { store } = await started();
    expect(store.ready).toBe(true);
    expect(store.lane).toBe("pricing");
  });

  it("files a caught line where it belongs, and undoes it", async () => {
    const { store } = await started();
    const promise = store.catch("Promise Maya the deck by Friday", {
      lane: "pricing",
      source: ARTICLE,
    });
    expect(promise?.where).toBe("Tasks, as a promise");
    expect(store.data.tasks.at(-1)).toMatchObject({ to: "Maya", due: "Friday", source: ARTICLE });
    promise?.undo();
    expect(store.data.tasks.some((task) => task.title === "Promise Maya the deck")).toBe(false);

    expect(store.catch("Decided: weekly releases", { lane: "pricing" })?.where).toBe(
      "Decisions log",
    );
    expect(store.data.brief.at(-1)).toMatchObject({
      section: "decisions",
      text: "Weekly releases",
    });
    expect(store.catch("an idea about onboarding", { lane: "pricing" })?.where).toBe("Inbox");
    expect(store.catch("   ", { lane: "pricing" })).toBeNull();
  });

  it("streams an answer into the card and sends exactly what it shows", async () => {
    const { store, port } = await started();
    const quote = { exact: "Customers anchor on the first price.", prefix: "", suffix: "" };
    const id = store.ask(ARTICLE, quote, "Is this true?", "claude");
    await settle();
    await settle();
    const card = store.data.cards.find((item) => item.id === id);
    const [mine, answer] = card?.messages ?? [];
    expect(mine).toMatchObject({ author: "me", asked: "claude", text: "Is this true?" });
    expect(answer).toMatchObject({ author: "claude", text: "Sample answer." });
    expect(answer?.streaming).toBeFalsy();
    expect(port.asked[0]?.prompt).toBe(mine?.sent);
  });

  it("asks both engines when told to, and keeps a failure on its own answer", async () => {
    const port = new FakePort();
    port.answer = [{ kind: "failed", failure: "limit" }];
    const { store } = await started(port);
    const id = store.ask(ARTICLE, null, "Summarize", "both");
    await settle();
    await settle();
    const card = store.data.cards.find((item) => item.id === id);
    expect(card?.messages.filter((message) => message.failure === "limit")).toHaveLength(2);
    expect(port.asked.map((request) => request.engine)).toEqual(["claude", "chatgpt"]);
  });

  it("parks a lane's tabs with a note and brings them back", async () => {
    const { store } = await started();
    const set = store.park("Pick up at the benchmark");
    expect(set?.tabs).toHaveLength(2);
    expect(store.tabsIn("pricing")).toHaveLength(0);
    expect(store.currentLane?.next).toBe("Pick up at the benchmark");
    store.unpark(set!.id);
    expect(store.tabsIn("pricing")).toHaveLength(2);
    expect(store.data.parked).toHaveLength(0);
  });

  it("reports a write the owner refused instead of claiming success", async () => {
    const port = new FakePort();
    const { store } = await started(port);
    port.refuse = true;
    store.comment(ARTICLE, null, "A note");
    await settle();
    expect(store.fault).toMatch(/could not be saved/u);
  });
});
