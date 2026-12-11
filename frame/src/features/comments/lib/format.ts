/**
 * Comments live in Markdown notes, one per source, so they are local files the
 * person can read, search and edit in Notes, online or not. This module is the
 * only place that writes or reads that shape. It reads leniently: a note the
 * person edited by hand still lists what it can.
 */

/** Where comments come from. Today a web page; a file preview can supply its
 *  own later without the tool changing. */
export type CommentSource = {
  kind: "page" | "file";
  /** What the note is matched by: a page address without its fragment. */
  key: string;
  title: string;
};

export type Comment = {
  /** The passage the comment is about, or empty for a comment on the page. */
  quote: string;
  body: string;
  /** As written in the note, `YYYY-MM-DD HH:mm` local time; may be empty. */
  at: string;
};

export type CommentsNote = { source: string; title: string; comments: Comment[] };

/** Longest passage kept with a comment, in characters. The page reader can
 *  find passages up to this length again. */
export const MAX_QUOTE_CHARS = 2048;
const MAX_TITLE_CHARS = 200;
const RULE = "---";
const SOURCE = "Source: ";

/** The address comments for a page are kept under: no fragment, no
 *  credentials. Null for anything that is not an ordinary web page. */
export function pageKey(url: string | null | undefined): string | null {
  if (!url) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  parsed.hash = "";
  parsed.username = "";
  parsed.password = "";
  return parsed.href;
}

/** Page titles are text, not Markdown. */
function escapeInline(text: string): string {
  return text.replace(/[\\`*_[\]<>~#]/gu, (c) => `\\${c}`);
}

function unescapeInline(text: string): string {
  return text.replace(/\\([\\`*_[\]<>~#])/gu, "$1");
}

function oneLine(text: string, limit: number): string {
  const line = text.replace(/\s+/gu, " ").trim();
  return line.length > limit ? `${line.slice(0, limit - 1).trimEnd()}…` : line;
}

export function displayTitle(source: CommentSource): string {
  const title = oneLine(source.title, MAX_TITLE_CHARS);
  if (title) return title;
  try {
    return new URL(source.key).host || source.key;
  } catch {
    return source.key;
  }
}

/** Clean selection text: trimmed, bounded, without control characters. */
export function cleanQuote(text: string): string {
  const cleaned = Array.from(text.replace(/\r\n?/gu, "\n").replace(/[ \t]+\n/gu, "\n"), (c) =>
    c === "\n" || c === "\t" || c >= " " ? c : "",
  )
    .join("")
    .replace(/\n{3,}/gu, "\n\n")
    .trim();
  return cleaned.length > MAX_QUOTE_CHARS
    ? `${cleaned.slice(0, MAX_QUOTE_CHARS - 1).trimEnd()}…`
    : cleaned;
}

/** The comment's text as written, with lines that would read as a rule or a
 *  quote marker in the note made safe. */
function safeBody(text: string): string {
  return text
    .replace(/\r\n?/gu, "\n")
    .trim()
    .split("\n")
    .map((line) => (/^\s*([-*_])(\s*\1){2,}\s*$/u.test(line) ? `\\${line.trimStart()}` : line))
    .map((line) => (/^\s*>/u.test(line) ? `\\${line.trimStart()}` : line))
    .join("\n");
}

function quoteBlock(quote: string): string {
  return quote
    .split("\n")
    .map((line) => (line.trim() ? `> ${line}` : ">"))
    .join("\n");
}

function entry(comment: Comment, stamped: boolean): string {
  const parts: string[] = [];
  if (comment.quote) parts.push(quoteBlock(comment.quote));
  if (comment.body.trim()) parts.push(safeBody(comment.body));
  if (stamped && comment.at) parts.push(`*${comment.at}*`);
  return parts.join("\n\n");
}

function heading(prefix: string, source: CommentSource): string {
  return `# ${prefix}${escapeInline(displayTitle(source))}`;
}

function sourceLine(source: CommentSource): string {
  return `${SOURCE}<${source.key}>`;
}

/** The whole note for a source's comments, oldest first. */
export function serialize(source: CommentSource, comments: Comment[], titlePrefix: string): string {
  const lines = [heading(titlePrefix, source), "", sourceLine(source), "", RULE, ""];
  for (const comment of comments) lines.push(entry(comment, true), "", RULE, "");
  return `${lines.join("\n").trimEnd()}\n`;
}

/** A note made from chosen comments or from a passage: no timestamps, page
 *  order, each entry set apart by a rule. */
export function extractNote(
  source: CommentSource,
  comments: Comment[],
  titlePrefix: string,
): string {
  const body = comments.map((comment) => entry(comment, false)).filter(Boolean);
  return `${[heading(titlePrefix, source), "", sourceLine(source), "", body.join(`\n\n${RULE}\n\n`)]
    .join("\n")
    .trimEnd()}\n`;
}

/** Adds an entry to a running note made by `extractNote`. */
export function appendToNote(markdown: string, comment: Comment): string {
  const piece = entry(comment, false);
  if (!piece) return markdown;
  return `${markdown.trimEnd()}\n\n${RULE}\n\n${piece}\n`;
}

const isRule = (line: string) => /^\s{0,3}([-*_])(\s*\1){2,}\s*$/u.test(line);
const STAMP = /^\s*[*_]([0-9]{4}-[0-9]{2}-[0-9]{2}(?: [0-9]{2}:[0-9]{2})?)[*_]\s*$/u;

/** The address in a note's `Source:` line, as `serialize` writes it. */
export function sourceOf(markdown: string): string | null {
  for (const line of markdown.split("\n").slice(0, 12)) {
    const match = /^\s*Source:\s*<?([^\s<>]+)>?\s*$/u.exec(line);
    if (match?.[1]) return match[1];
  }
  return null;
}

function parseEntry(lines: string[]): Comment | null {
  const quote: string[] = [];
  const body: string[] = [];
  let at = "";
  let inQuote = true;
  for (const line of lines) {
    const stamped = STAMP.exec(line);
    if (stamped) {
      at = stamped[1] ?? "";
      continue;
    }
    if (inQuote && /^\s{0,3}>/u.test(line)) {
      quote.push(line.replace(/^\s{0,3}> ?/u, ""));
      continue;
    }
    if (inQuote && !line.trim() && quote.length === 0) continue;
    inQuote = false;
    body.push(line.replace(/^\\(?=\s*([-*_>]))/u, ""));
  }
  const result = {
    quote: quote.join("\n").trim(),
    body: body.join("\n").trim(),
    at,
  };
  return result.quote || result.body ? result : null;
}

/** Reads a note `serialize` wrote, or one edited since. */
export function parse(markdown: string): CommentsNote | null {
  const source = sourceOf(markdown);
  if (!source) return null;
  const lines = markdown.replace(/\r\n?/gu, "\n").split("\n");
  const title = unescapeInline(
    (lines.find((line) => /^#\s/u.test(line)) ?? "").replace(/^#\s+/u, ""),
  ).trim();
  const start = lines.findIndex((line) => /^\s*Source:/u.test(line)) + 1;
  const comments: Comment[] = [];
  let chunk: string[] = [];
  const flush = () => {
    const comment = parseEntry(chunk);
    if (comment) comments.push(comment);
    chunk = [];
  };
  for (const line of lines.slice(start)) {
    if (isRule(line)) flush();
    else chunk.push(line);
  }
  flush();
  return { source, title, comments };
}

/** Words that find a source's note through Notes search: the address's own
 *  words, as the search index splits them. Matches are checked afterwards. */
export function searchWords(key: string): string {
  const words = key
    .replace(/^[a-z]+:\/\//iu, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 1 && word.toLowerCase() !== "www");
  return [...new Set(words)].slice(0, 8).join(" ");
}

/** Local time as the note writes it. */
export function stamp(date: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())} ${two(
    date.getHours(),
  )}:${two(date.getMinutes())}`;
}

/** The time now, as the note writes it. */
export const now = () => stamp(new Date());

/** Same entry: what edit and delete look for again after the file changed. */
export function sameComment(a: Comment, b: Comment): boolean {
  return a.quote === b.quote && a.body === b.body && a.at === b.at;
}

const MAX_TASK_TITLE = 120;
const MAX_DESCRIPTION = 4096;

/** A task's title from one comment: its first line, else the passage's. */
export function taskTitle(comment: Comment): string {
  const first = (text: string) => text.split("\n").find((line) => line.trim()) ?? "";
  return oneLine(first(comment.body) || first(comment.quote), MAX_TASK_TITLE);
}

/** A task's description: each passage in quotes, then what was said about it.
 *  Cut at an entry so nothing ends mid-sentence; `more` names what was left. */
export function taskDescription(comments: Comment[], more: (count: number) => string): string {
  const pieces = comments.map((comment) =>
    [comment.quote ? `“${comment.quote}”` : "", comment.body.trim()].filter(Boolean).join("\n"),
  );
  let text = "";
  for (const [index, piece] of pieces.entries()) {
    const next = text ? `${text}\n\n${piece}` : piece;
    const tail = index < pieces.length - 1 ? `\n\n${more(pieces.length - index - 1)}` : "";
    if (next.length + tail.length > MAX_DESCRIPTION) {
      const left = pieces.length - index;
      return text ? `${text}\n\n${more(left)}` : piece.slice(0, MAX_DESCRIPTION);
    }
    text = next;
  }
  return text;
}
