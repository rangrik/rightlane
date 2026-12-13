// Right Lane: moving blocks, daily note dates, word counts and note history.
import { describe, expect, test } from "vitest";
import { getSchema } from "@tiptap/core";
import { EditorState, TextSelection, type Transaction } from "@tiptap/pm/state";
import { noteSchemaExtensions } from "../../lib/markdown/schema";
import { parse } from "../../lib/markdown/parse";
import { moveBlock } from "../../lib/rightlane/editor";
import { dayOf, isoDay, openDay, shiftDay, stepDay } from "../../lib/rightlane/daily";
import { readingMinutes, wordCount } from "../../lib/rightlane/stats";
import { NoteHistory } from "../../lib/rightlane/history.svelte";

const schema = getSchema(noteSchemaExtensions());

function stateOf(markdown: string, caretIn: string): EditorState {
  const doc = schema.nodeFromJSON(parse(markdown).doc);
  let at = -1;
  doc.descendants((node, pos) => {
    if (at === -1 && node.isText && node.text!.includes(caretIn))
      at = pos + node.text!.indexOf(caretIn);
  });
  const state = EditorState.create({ schema, doc });
  return state.apply(state.tr.setSelection(TextSelection.create(doc, at)));
}

function move(state: EditorState, direction: -1 | 1): EditorState | null {
  let next: Transaction | null = null;
  return moveBlock(state, (tr) => (next = tr), direction) && next ? state.apply(next) : null;
}

function texts(state: EditorState): string[] {
  const out: string[] = [];
  state.doc.forEach((node) => out.push(node.textContent));
  return out;
}

describe("moving blocks", () => {
  test("a paragraph moves past its neighbour, caret and all", () => {
    const state = stateOf("# T\n\nOne\n\nTwo\n\nThree", "Two");
    const up = move(state, -1)!;
    expect(texts(up)).toEqual(["T", "Two", "One", "Three"]);
    expect(up.selection.$from.parent.textContent).toBe("Two");
    const down = move(state, 1)!;
    expect(texts(down)).toEqual(["T", "One", "Three", "Two"]);
  });

  test("a list item moves within its list", () => {
    const state = stateOf("- a\n- b\n- c", "b");
    const up = move(state, -1)!;
    expect(up.doc.firstChild!.childCount).toBe(3);
    expect(up.doc.firstChild!.child(0).textContent).toBe("b");
  });

  test("nothing moves past the edge", () => {
    expect(move(stateOf("First\n\nSecond", "First"), -1)).toBeNull();
    expect(move(stateOf("First\n\nSecond", "Second"), 1)).toBeNull();
  });
});

describe("daily notes", () => {
  test("only a real ISO date is a day", () => {
    expect(isoDay(dayOf("2026-12-13")!)).toBe("2026-12-13");
    expect(dayOf("2026-02-30")).toBeNull();
    expect(dayOf("Meeting 2026-12-13")).toBeNull();
    expect(dayOf(null)).toBeNull();
  });

  test("days step across months and years", () => {
    expect(isoDay(shiftDay(dayOf("2026-12-31")!, 1))).toBe("2027-01-01");
    expect(isoDay(shiftDay(dayOf("2026-03-01")!, -1))).toBe("2026-02-28");
  });

  test("an existing day opens; a missing one is made", async () => {
    const calls: string[] = [];
    const host = {
      resolveTargets: async (targets: string[]) =>
        Object.fromEntries(targets.map((t) => [t, t === "2026-12-13" ? { id: "N1" } : null])),
      open: async (id: string) => (calls.push(`open ${id}`), true),
      create: async (markdown = "") => (calls.push(`create ${markdown}`), true),
    };
    await openDay(host, dayOf("2026-12-13")!);
    await openDay(host, dayOf("2026-12-14")!);
    expect(calls).toEqual(["open N1", "create # 2026-12-14\n"]);
  });

  test("a step goes to the nearest day with a note, or today, and never makes one", async () => {
    const notes = new Set(["2026-12-01"]);
    const host = {
      resolveTargets: async (targets: string[]) =>
        Object.fromEntries(targets.map((t) => [t, notes.has(t) ? { id: t } : null])),
      open: async () => true,
      create: async () => {
        throw new Error("a step must not make a note");
      },
    };
    const today = dayOf("2026-12-13")!;
    const step = async (from: string, direction: -1 | 1) => {
      const day = await stepDay(host, dayOf(from)!, direction, today);
      return day && isoDay(day);
    };
    expect(await step("2026-12-13", -1)).toBe("2026-12-01");
    expect(await step("2026-12-13", 1)).toBeNull();
    expect(await step("2026-12-01", -1)).toBeNull();
    expect(await step("2026-12-01", 1)).toBe("2026-12-13");
    expect(await step("2026-06-01", 1)).toBe("2026-12-13");
  });
});

describe("length", () => {
  test("counts words, not Markdown", () => {
    expect(wordCount("# Title\n\n- [ ] **Buy** milk\n\n| a | b |\n| - | - |")).toBe(5);
    expect(wordCount("It’s ==fine==, don't worry.")).toBe(4);
    expect(wordCount("")).toBe(0);
    expect(readingMinutes(10)).toBe(1);
    expect(readingMinutes(690)).toBe(3);
  });
});

describe("history", () => {
  test("steps back and forward, and a new visit drops what was ahead", () => {
    const history = new NoteHistory();
    history.visit("a");
    history.visit("b");
    history.visit("c");
    expect(history.step(-1)).toBe("b");
    history.visit("b");
    expect(history.canForward).toBe(true);
    expect(history.step(-1)).toBe("a");
    history.visit("a");
    history.visit("d");
    expect(history.canForward).toBe(false);
    expect(history.step(-1)).toBe("a");
  });

  test("a note that is gone is skipped", () => {
    const history = new NoteHistory();
    for (const id of ["a", "b", "c"]) history.visit(id);
    history.forget("b");
    expect(history.step(-1)).toBe("a");
  });
});
