import { Marked, type Token, type TokenizerExtension, type Tokens } from "marked";

/**
 * Markdown as a tree of safe parts. Answers and notes are untrusted text, so
 * nothing here becomes HTML: raw markup is shown as the words it is.
 */
export type Inline =
  | { kind: "text"; text: string }
  | { kind: "strong" | "em"; children: Inline[] }
  | { kind: "code"; text: string }
  | { kind: "link"; href: string; children: Inline[] }
  /** `[[Note title]]`, a link to another note in the Bank. */
  | { kind: "wiki"; title: string };

export type Block =
  | { kind: "paragraph"; children: Inline[] }
  | { kind: "heading"; level: number; children: Inline[] }
  | { kind: "list"; ordered: boolean; items: Inline[][] }
  | { kind: "quote"; children: Inline[] }
  | { kind: "table"; head: Inline[][]; rows: Inline[][][] }
  | { kind: "code"; text: string }
  | { kind: "meta"; text: string };

const wiki: TokenizerExtension = {
  name: "wiki",
  level: "inline",
  start: (source) => {
    const at = source.indexOf("[[");
    return at === -1 ? undefined : at;
  },
  tokenizer(source) {
    const match = /^\[\[([^\]\n]{1,120})\]\]/u.exec(source);
    return match ? { type: "wiki", raw: match[0], title: match[1] } : undefined;
  },
};

const lexer = new Marked({ gfm: true, breaks: false, extensions: [wiki] });
const safeHref = (href: string) => /^https?:\/\//iu.test(href.trim());

function inline(tokens: readonly Token[] | undefined): Inline[] {
  const out: Inline[] = [];
  for (const token of tokens ?? []) {
    switch (token.type) {
      case "strong":
      case "em":
        out.push({ kind: token.type, children: inline((token as Tokens.Strong).tokens) });
        break;
      case "codespan":
        out.push({ kind: "code", text: (token as Tokens.Codespan).text });
        break;
      case "link": {
        const link = token as Tokens.Link;
        const children = inline(link.tokens);
        if (safeHref(link.href)) out.push({ kind: "link", href: link.href.trim(), children });
        else out.push(...children);
        break;
      }
      case "wiki":
        out.push({ kind: "wiki", title: (token as unknown as { title: string }).title });
        break;
      case "text": {
        const text = token as Tokens.Text;
        if (text.tokens?.length) out.push(...inline(text.tokens));
        else out.push({ kind: "text", text: text.text });
        break;
      }
      case "escape":
        out.push({ kind: "text", text: (token as Tokens.Escape).text });
        break;
      case "br":
        out.push({ kind: "text", text: " " });
        break;
      default:
        out.push({ kind: "text", text: token.raw });
    }
  }
  return out;
}

function flatInline(tokens: readonly Token[] | undefined): Inline[] {
  const parts: Inline[] = [];
  for (const token of tokens ?? []) {
    if (token.type === "paragraph" || token.type === "text") {
      const children = (token as Tokens.Paragraph).tokens;
      parts.push(
        ...(children?.length ? inline(children) : [{ kind: "text" as const, text: token.raw }]),
      );
    } else if (token.type === "space") continue;
    else parts.push(...inline([token]));
  }
  return parts;
}

export function parse(markdown: string): Block[] {
  let source = markdown;
  const blocks: Block[] = [];
  // Front matter is shown quietly, as the file's own header.
  const front = /^---\n([\s\S]*?)\n---\n?/u.exec(source);
  if (front?.[1]) {
    blocks.push({ kind: "meta", text: front[1] });
    source = source.slice(front[0].length);
  }
  for (const token of lexer.lexer(source)) {
    switch (token.type) {
      case "heading": {
        const heading = token as Tokens.Heading;
        blocks.push({ kind: "heading", level: heading.depth, children: inline(heading.tokens) });
        break;
      }
      case "paragraph":
        blocks.push({ kind: "paragraph", children: inline((token as Tokens.Paragraph).tokens) });
        break;
      case "list": {
        const list = token as Tokens.List;
        blocks.push({
          kind: "list",
          ordered: list.ordered,
          items: list.items.map((item) => flatInline(item.tokens)),
        });
        break;
      }
      case "blockquote":
        blocks.push({ kind: "quote", children: flatInline((token as Tokens.Blockquote).tokens) });
        break;
      case "table": {
        const table = token as Tokens.Table;
        blocks.push({
          kind: "table",
          head: table.header.map((cell) => inline(cell.tokens)),
          rows: table.rows.map((row) => row.map((cell) => inline(cell.tokens))),
        });
        break;
      }
      case "code":
        blocks.push({ kind: "code", text: (token as Tokens.Code).text });
        break;
      case "space":
      case "hr":
        break;
      default:
        blocks.push({ kind: "paragraph", children: [{ kind: "text", text: token.raw }] });
    }
  }
  return blocks;
}
