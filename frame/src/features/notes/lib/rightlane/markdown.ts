// Right Lane: the Markdown the notes editor reads and writes beyond
// Zephium's own (rightlane/README.md, "Notes"). Upstream's parser and
// serializer call in here through two small hooks, so a sync touches only
// those hooks.
//
// - Highlights: `==text==`, as Obsidian, Bear and iA Writer write them.
// - Callouts: a quote that starts with `[!kind]`, as GitHub and Obsidian
//   write them (`> [!tip] Optional title`).
// - Tables: GitHub tables, one line of text per cell.
import type { JSONContent } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import type { Token, Tokens, TokenizerAndRendererExtension } from "marked";

type MarkJSON = { type: string; attrs?: Record<string, unknown> };

/** `==text==`. The text may not start or end with a space, nor be empty. */
export const highlightToken: TokenizerAndRendererExtension = {
  name: "highlight",
  level: "inline",
  start: (source) => {
    const at = source.indexOf("==");
    return at === -1 ? undefined : at;
  },
  tokenizer(source) {
    const match = /^==(?=[^\s=])([^\n]*?[^\s\\])==(?!=)/u.exec(source);
    if (!match) return undefined;
    return {
      type: "highlight",
      raw: match[0],
      text: match[1]!,
      tokens: this.lexer.inlineTokens(match[1]!),
    };
  },
  renderer: () => "",
};

type InlineParser = (tokens: Token[] | undefined, marks: MarkJSON[]) => JSONContent[];

/** Inline content upstream's parser does not know, or `null`. */
export function parseInline(
  token: Token,
  marks: MarkJSON[],
  inline: InlineParser,
): JSONContent[] | null {
  if (token.type !== "highlight") return null;
  const mark = { type: "highlight" };
  return inline(
    token.tokens,
    marks.some((known) => known.type === "highlight") ? marks : [...marks, mark],
  );
}

const CALLOUT = /^\[!([A-Za-z][\w-]{0,23})\]([+-]?)[ \t]*([^\n]*)(?:\n|$)/u;

type BlockParser = {
  lex: (source: string) => Token[];
  children: (tokens: Token[]) => JSONContent[] | null;
  inline: InlineParser;
};

function callout(token: Tokens.Blockquote, parser: BlockParser): JSONContent | null {
  const head = CALLOUT.exec(token.text);
  if (!head) return null;
  const rest = token.text.slice(head[0].length);
  const content = rest.trim() ? parser.children(parser.lex(rest)) : [{ type: "paragraph" }];
  if (!content?.length) return null;
  return {
    type: "callout",
    attrs: { kind: head[1]!, fold: head[2] || null, title: head[3]!.trim() || null },
    content,
  };
}

function table(token: Tokens.Table, parser: BlockParser): JSONContent {
  const width = token.header.length;
  const row = (cells: Tokens.TableCell[], header: boolean): JSONContent => ({
    type: "tableRow",
    content: Array.from({ length: width }, (_, index) => {
      const cell = cells[index];
      const content = cell ? parser.inline(cell.tokens, []) : [];
      return {
        type: header ? "tableHeader" : "tableCell",
        attrs: { align: token.align[index] ?? null },
        content: [{ type: "paragraph", ...(content.length ? { content } : {}) }],
      };
    }),
  });
  return {
    type: "table",
    content: [row(token.header, true), ...token.rows.map((cells) => row(cells, false))],
  };
}

/** A block upstream's parser does not render, or `null` to leave it be. */
export function parseBlock(token: Token, nested: boolean, parser: BlockParser): JSONContent | null {
  if (token.type === "blockquote") return callout(token as Tokens.Blockquote, parser);
  // A table inside a list or quote stays as written.
  if (token.type === "table" && !nested) return table(token as Tokens.Table, parser);
  return null;
}

type BlockWriter = {
  /** A paragraph's text, as upstream writes it. */
  inline: (node: Node) => string;
  /** The blocks inside a container, as upstream writes them. */
  blocks: (node: Node) => string;
};

/** A table cell's text on one line, with its pipes escaped. */
function cellText(text: string): string {
  return text.replace(/\n/gu, " ").replace(/(?<!\\)\|/gu, "\\|");
}

function width(text: string): number {
  return [...text].length;
}

function writeTable(node: Node, writer: BlockWriter): string {
  const rows: string[][] = [];
  const align: (string | null)[] = [];
  node.forEach((row, _offset, rowIndex) => {
    const cells: string[] = [];
    row.forEach((cell) => {
      if (rowIndex === 0) align.push((cell.attrs.align as string | null) ?? null);
      cells.push(cell.firstChild ? cellText(writer.inline(cell.firstChild)) : "");
    });
    rows.push(cells);
  });
  const columns = align.length;
  const widths = Array.from({ length: columns }, (_, column) =>
    Math.max(3, ...rows.map((cells) => width(cells[column] ?? ""))),
  );
  const line = (cells: string[]) =>
    `| ${widths
      .map((size, column) => {
        const text = cells[column] ?? "";
        const room = size - width(text);
        if (align[column] === "right") return " ".repeat(room) + text;
        if (align[column] === "center") {
          const before = Math.floor(room / 2);
          return " ".repeat(before) + text + " ".repeat(room - before);
        }
        return text + " ".repeat(room);
      })
      .join(" | ")} |`;
  const rule = `| ${widths
    .map((size, column) => {
      const side = align[column];
      const dashes = "-".repeat(Math.max(1, size - (side === "center" ? 2 : side ? 1 : 0)));
      if (side === "center") return `:${dashes}:`;
      if (side === "left") return `:${dashes}`;
      if (side === "right") return `${dashes}:`;
      return dashes;
    })
    .join(" | ")} |`;
  return [line(rows[0] ?? []), rule, ...rows.slice(1).map(line)].join("\n");
}

function writeCallout(node: Node, writer: BlockWriter): string {
  const title = node.attrs.title ? ` ${String(node.attrs.title).replace(/\n/gu, " ")}` : "";
  const head = `> [!${String(node.attrs.kind || "note")}]${node.attrs.fold ?? ""}${title}`;
  const empty = node.childCount === 1 && node.firstChild!.content.size === 0;
  if (empty) return head;
  const body = writer
    .blocks(node)
    .split("\n")
    .map((line) => (line ? `> ${line}` : ">"))
    .join("\n");
  return `${head}\n${body}`;
}

/** A block upstream's serializer does not know, or `null`. */
export function writeBlock(node: Node, writer: BlockWriter): string | null {
  if (node.type.name === "table") return writeTable(node, writer);
  if (node.type.name === "callout") return writeCallout(node, writer);
  return null;
}

/** The delimiter of a mark upstream's serializer does not know, or `null`. */
export function markDelimiter(name: string): string | null {
  return name === "highlight" ? "==" : null;
}
