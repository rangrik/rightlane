import { describe, expect, it } from "vitest";
import { parse } from "../lib/markdown";

describe("parse", () => {
  it("shows raw markup as text, never as HTML", () => {
    const [block] = parse('<img src=x onerror="alert(1)"> hello');
    expect(JSON.stringify(block)).not.toContain('"kind":"html"');
    expect(JSON.stringify(block)).toContain("onerror");
  });

  it("keeps only web links, and reads note links", () => {
    const [block] = parse("[ok](https://a.example) [bad](javascript:alert(1)) [[Anchoring notes]]");
    expect(block?.kind).toBe("paragraph");
    const parts = block?.kind === "paragraph" ? block.children : [];
    expect(parts.filter((part) => part.kind === "link")).toHaveLength(1);
    expect(parts).toContainEqual({ kind: "wiki", title: "Anchoring notes" });
  });

  it("reads lists, tables and front matter", () => {
    const blocks = parse(
      "---\nsource: x\n---\n\n1. one\n2. two\n\n| a | b |\n| - | - |\n| 1 | 2 |",
    );
    expect(blocks.map((block) => block.kind)).toEqual(["meta", "list", "table"]);
  });
});
