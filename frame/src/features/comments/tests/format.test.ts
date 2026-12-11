import { describe, expect, test } from "vitest";
import {
  appendToNote,
  cleanQuote,
  extractNote,
  MAX_QUOTE_CHARS,
  pageKey,
  parse,
  searchWords,
  serialize,
  sourceOf,
  stamp,
  taskDescription,
  taskTitle,
  type Comment,
  type CommentSource,
} from "../lib/format";

const SOURCE: CommentSource = {
  kind: "page",
  key: "https://example.com/guide/start?lang=en",
  title: "A *starred* guide",
};
const PREFIX = "Comments on ";

describe("pageKey", () => {
  test("drops the fragment and credentials of web pages", () => {
    expect(pageKey("https://user:pw@example.com/a#part")).toBe("https://example.com/a");
    expect(pageKey("http://example.com")).toBe("http://example.com/");
  });

  test("refuses anything that is not an ordinary web page", () => {
    for (const url of [null, undefined, "", "not a url", "file:///Users/a.pdf", "zephium://newtab"])
      expect(pageKey(url)).toBeNull();
  });
});

describe("the comments note", () => {
  const comments: Comment[] = [
    { quote: "First passage\nover two lines", body: "What I think", at: "2026-12-11 10:20" },
    { quote: "", body: "A comment on the page itself", at: "2026-12-11 10:21" },
    { quote: "Third", body: "Uses > and\n---\nin the middle", at: "" },
  ];

  test("reads back what it writes", () => {
    const markdown = serialize(SOURCE, comments, PREFIX);
    expect(
      markdown.startsWith(
        "# Comments on A \\*starred\\* guide\n\nSource: <https://example.com/guide/start?lang=en>\n",
      ),
    ).toBe(true);
    const note = parse(markdown);
    expect(note?.source).toBe(SOURCE.key);
    expect(note?.title).toBe("Comments on A *starred* guide");
    expect(note?.comments).toEqual(comments);
  });

  test("an empty note has its source and no comments", () => {
    const note = parse(serialize(SOURCE, [], PREFIX));
    expect(note?.comments).toEqual([]);
    expect(sourceOf(serialize(SOURCE, [], PREFIX))).toBe(SOURCE.key);
  });

  test("a note edited by hand still lists what it can", () => {
    const markdown = [
      "# Comments on something",
      "",
      "Source: https://example.com/x",
      "",
      "***",
      "",
      "> kept",
      "",
      "Added in Notes",
      "",
      "_2026-01-02 03:04_",
      "",
      "* * *",
      "",
      "",
    ].join("\n");
    expect(parse(markdown)?.comments).toEqual([
      { quote: "kept", body: "Added in Notes", at: "2026-01-02 03:04" },
    ]);
  });

  test("a note without a source is not a comments note", () => {
    expect(parse("# Just a note\n\nSome text\n")).toBeNull();
  });
});

describe("notes made from comments", () => {
  const items: Comment[] = [
    { quote: "One", body: "first", at: "2026-12-11 10:20" },
    { quote: "", body: "second", at: "2026-12-11 10:21" },
  ];

  test("have no timestamps and keep the source", () => {
    const markdown = extractNote(SOURCE, items, "Notes from ");
    expect(markdown).toBe(
      "# Notes from A \\*starred\\* guide\n\nSource: <https://example.com/guide/start?lang=en>\n\n> One\n\nfirst\n\n---\n\nsecond\n",
    );
  });

  test("a running note grows by one entry at a time", () => {
    const start = extractNote(SOURCE, [items[0]!], "Highlights from ");
    const next = appendToNote(start, { quote: "Two", body: "", at: "" });
    expect(next.endsWith("first\n\n---\n\n> Two\n")).toBe(true);
    expect(appendToNote(next, { quote: "", body: "  ", at: "" })).toBe(next);
  });
});

describe("tasks made from comments", () => {
  test("take their title from the comment, else the passage", () => {
    expect(taskTitle({ quote: "q", body: "\nCall Sam\nabout it", at: "" })).toBe("Call Sam");
    expect(taskTitle({ quote: "Passage only", body: "", at: "" })).toBe("Passage only");
    expect(taskTitle({ quote: "", body: "x".repeat(300), at: "" })).toHaveLength(120);
  });

  test("describe every passage, cut at an entry when too long", () => {
    const more = (count: number) => `+${count} more`;
    expect(
      taskDescription(
        [
          { quote: "A", body: "one", at: "" },
          { quote: "", body: "two", at: "" },
        ],
        more,
      ),
    ).toBe("“A”\none\n\ntwo");
    const long = Array.from({ length: 5 }, () => ({ quote: "", body: "y".repeat(1500), at: "" }));
    const text = taskDescription(long, more);
    expect(text.length).toBeLessThanOrEqual(4096);
    expect(text.endsWith("+3 more")).toBe(true);
  });
});

test("selections are cleaned and bounded", () => {
  expect(cleanQuote("  a\u0000b \r\n\n\n\nc  ")).toBe("ab\n\nc");
  expect(cleanQuote("z".repeat(MAX_QUOTE_CHARS + 5))).toHaveLength(MAX_QUOTE_CHARS);
});

test("search words are the address's own words", () => {
  expect(searchWords("https://www.example.com/guide/start?lang=en")).toBe(
    "example com guide start lang en",
  );
  expect(searchWords("https://a.b/")).toBe("");
});

test("timestamps are local minutes", () => {
  expect(stamp(new Date(2026, 0, 2, 3, 4))).toBe("2026-01-02 03:04");
});
