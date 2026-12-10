import { describe, expect, it } from "vitest";
import { readCatch } from "../capture";

describe("readCatch", () => {
  it("files a typed prefix over any guess", () => {
    expect(readCatch("Decided: annual is the default")).toEqual({
      kind: "decision",
      title: "Annual is the default",
    });
    expect(readCatch("todo: renew the domain")).toEqual({
      kind: "task",
      title: "Renew the domain",
    });
    expect(readCatch("q: does refresh break offline mode")).toMatchObject({ kind: "question" });
  });

  it("reads a promise and who it is owed to", () => {
    expect(readCatch("Promise Maya the deck by Friday")).toEqual({
      kind: "promise",
      title: "Promise Maya the deck",
      due: "Friday",
      to: "Maya",
    });
    expect(readCatch("I'll send Dev the query tomorrow")).toMatchObject({
      kind: "promise",
      due: "Tomorrow",
      to: "Dev",
    });
  });

  it("does not take a name for a month", () => {
    expect(readCatch("Owe Mayank a reply")?.to).toBe("Mayank");
    expect(readCatch("Promise Maya a call")?.to).toBe("Maya");
  });

  it("reads a date only at the very end of the line", () => {
    expect(readCatch("Meet the Friday team")).toEqual({
      kind: "thought",
      title: "Meet the Friday team",
    });
    expect(readCatch("Draft the launch post on Dec 14")).toEqual({
      kind: "task",
      title: "Draft the launch post",
      due: "Dec 14",
    });
  });

  it("keeps questions and plain thoughts apart", () => {
    expect(readCatch("Is the churn query split by discount?")?.kind).toBe("question");
    expect(readCatch("pricing page could show annual first")?.kind).toBe("thought");
  });

  it("refuses empty lines and lines that are only a date", () => {
    expect(readCatch("   ")).toBeNull();
    expect(readCatch("todo: tomorrow")?.title).toBe("Tomorrow");
  });
});
