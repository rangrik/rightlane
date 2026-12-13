// Right Lane: highlights, callouts and tables read from and written back to
// Markdown (see ../markdown.ts).
import { describe, expect, test } from "vitest";
import { getSchema, type JSONContent } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { MarkdownDocument } from "../../lib/markdown/document";
import { noteSchemaExtensions } from "../../lib/markdown/schema";
import { parse } from "../../lib/markdown/parse";
import { semantic, writeBlock } from "../../lib/markdown/serialize";

const schema = getSchema(noteSchemaExtensions());

function doc(markdown: string): Node {
  return schema.nodeFromJSON(parse(markdown).doc);
}

/** Every block written from scratch, as if each had been edited. */
function rewritten(markdown: string): string {
  const parts: string[] = [];
  doc(markdown).forEach((child) => parts.push(writeBlock(child)));
  return parts.join("\n\n");
}

function meaning(markdown: string): JSONContent {
  return semantic(doc(markdown).toJSON() as JSONContent);
}

describe("highlights", () => {
  test("read as a mark and write back the same", () => {
    const node = doc("Keep ==this part== in mind.").firstChild!;
    const marked = node.child(1);
    expect(marked.text).toBe("this part");
    expect(marked.marks.map((mark) => mark.type.name)).toEqual(["highlight"]);
    expect(rewritten("Keep ==this part== in mind.")).toBe("Keep ==this part== in mind.");
  });

  test("hold other formatting", () => {
    expect(rewritten("==**bold** inside==")).toBe("==**bold** inside==");
  });

  test("leave lone or spaced equals signs as text", () => {
    for (const text of ["a == b", "== not ==", "x=y"]) {
      const node = doc(text).firstChild!;
      expect(node.textContent).toBe(text);
      expect(node.firstChild!.marks).toHaveLength(0);
    }
  });

  test("escape text that would read as a highlight", () => {
    const paragraph = schema.nodes.paragraph!.create(null, schema.text("a ==b== c"));
    const written = writeBlock(paragraph);
    expect(doc(written).firstChild!.textContent).toBe("a ==b== c");
    expect(doc(written).firstChild!.firstChild!.marks).toHaveLength(0);
  });
});

describe("callouts", () => {
  test("read their kind, title and blocks", () => {
    const callout = doc(
      "> [!tip] Before you start\n> Read the **brief**.\n>\n> - one\n> - two",
    ).firstChild!;
    expect(callout.type.name).toBe("callout");
    expect(callout.attrs).toMatchObject({ kind: "tip", title: "Before you start" });
    expect(callout.childCount).toBe(2);
    expect(callout.child(1).type.name).toBe("bulletList");
  });

  test("write back as GitHub and Obsidian write them", () => {
    const source = "> [!warning] Careful\n> Backups first.\n>\n> - one\n> - two";
    expect(rewritten(source)).toBe(source);
    expect(rewritten("> [!NOTE]\n> Plain.")).toBe("> [!NOTE]\n> Plain.");
    expect(rewritten("> [!faq]- Folded\n> Answer.")).toBe("> [!faq]- Folded\n> Answer.");
  });

  test("an empty callout is its first line", () => {
    expect(doc("> [!note]").firstChild!.type.name).toBe("callout");
    expect(rewritten("> [!note]")).toBe("> [!note]");
  });

  test("an ordinary quote stays a quote", () => {
    expect(doc("> Just a quote [!tip]").firstChild!.type.name).toBe("blockquote");
  });
});

describe("tables", () => {
  const source = [
    "| Name    | Count | Note   |",
    "| :------ | ----: | :----: |",
    "| Apples  | 3     | *ripe* |",
    "| Pears   | 12    |        |",
  ].join("\n");

  test("read rows, cells and alignment", () => {
    const table = doc(source).firstChild!;
    expect(table.type.name).toBe("table");
    expect(table.childCount).toBe(3);
    expect(table.child(0).child(0).type.name).toBe("tableHeader");
    expect(table.child(1).child(0).type.name).toBe("tableCell");
    expect(table.child(0).child(1).attrs.align).toBe("right");
    expect(table.child(1).child(2).textContent).toBe("ripe");
  });

  test("an untouched table is kept byte for byte", () => {
    const messy = "|a|b|\n|-|-|\n|1|2|\n\nAfter.\n";
    const document = new MarkdownDocument(messy);
    const node = schema.nodeFromJSON(document.json);
    document.bind(node);
    expect(document.serialize(node)).toBe(messy);
  });

  test("an edited table is written padded and reads back the same", () => {
    const written = rewritten("|a|b|\n|:-:|-|\n|1|two words|");
    expect(written).toBe("|  a  | b         |\n| :-: | --------- |\n|  1  | two words |");
    expect(meaning(written)).toEqual(meaning("|a|b|\n|:-:|-|\n|1|two words|"));
  });

  test("pipes in a cell are escaped", () => {
    const written = rewritten("| a |\n| - |\n| x \\| y |");
    expect(doc(written).firstChild!.child(1).textContent).toBe("x | y");
  });

  test("short rows are filled to the header's width", () => {
    const table = doc("| a | b |\n| - | - |\n| 1 |").firstChild!;
    expect(table.child(1).childCount).toBe(2);
  });

  test("a table inside a list stays as written", () => {
    const list = doc("- item\n\n  | a |\n  | - |\n  | 1 |").firstChild!;
    expect(list.type.name).toBe("rawBlock");
  });
});
