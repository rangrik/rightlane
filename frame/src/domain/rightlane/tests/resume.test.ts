import { describe, expect, it } from "vitest";
import { bareMinimum, earlierAnswer, guessNext, tinyStep, whereWasI } from "../resume";
import { data } from "./fixtures";

describe("earlierAnswer", () => {
  it("finds a short question inside a longer one asked before", () => {
    expect(earlierAnswer(data(), "how deep are discounts this year")).toMatchObject({
      card: "card-discount",
      answer: "About 17%, down from 22%.",
    });
  });

  it("needs more than one shared word", () => {
    expect(earlierAnswer(data(), "discounts")).toBeNull();
    expect(earlierAnswer(data(), "how deep is the ocean")).toBeNull();
  });

  it("ignores answers that never arrived", () => {
    const records = data();
    const reply = records.cards[0]!.messages[1]!;
    reply.failure = "limit";
    expect(earlierAnswer(records, "how deep are discounts this year")).toBeNull();
  });
});

describe("bareMinimum", () => {
  it("keeps only what breaks today, promises first, and moves nothing", () => {
    const records = data();
    const { must, later } = bareMinimum(records.tasks);
    expect(must.map((task) => task.id)).toEqual(["t-must", "t-due"]);
    expect(later.map((task) => task.id)).toEqual(["t-later"]);
    expect(records.tasks).toHaveLength(4);
  });
});

describe("guessNext", () => {
  it("prefers an unanswered question, then the named step", () => {
    const records = data();
    expect(guessNext(records, "pricing")).toBe("Pull three quotes into the deck");
    records.cards[0]!.messages.push({
      id: "m3",
      author: "me",
      text: "And for annual plans?",
      at: 1,
      asked: "claude",
    });
    expect(guessNext(records, "pricing")).toBe("Get an answer to: And for annual plans?");
  });

  it("falls back to where reading stopped", () => {
    const records = data();
    records.lanes[0]!.next = "";
    expect(guessNext(records, "pricing")).toBe("Keep reading Why the first price wins from 40%");
  });
});

describe("whereWasI", () => {
  it("names the last step, the next one and what is still open", () => {
    const resume = whereWasI(data(), "pricing");
    expect(resume).toMatchObject({
      last: "Read the benchmark",
      next: "Pull three quotes into the deck",
    });
    expect(whereWasI(data(), "auth")).toBeNull();
  });
});

describe("tinyStep", () => {
  it("keeps a step the person wrote, and makes a small one otherwise", () => {
    expect(tinyStep({ id: "a", title: "Reply", done: false, at: 0, firstStep: "Open mail" })).toBe(
      "Open mail",
    );
    expect(tinyStep({ id: "b", title: "Deck", to: "Maya", done: false, at: 0 })).toContain("Maya");
    expect(tinyStep({ id: "c", title: "Write the launch post", done: false, at: 0 })).toBe(
      "Write one rough sentence. It does not have to be good.",
    );
  });
});
