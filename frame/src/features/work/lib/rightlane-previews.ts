/**
 * Right Lane: what Work cards show of a tab or an imported file, so a card is
 * a preview and not a box with a name.
 *
 * Tabs: the tab switcher's own native capture, asked for when the card shows
 * and again while it stays, so it follows the page. A miss is asked again
 * shortly, since asking queues the capture. The last picture of each tab is
 * kept here, so a card that remounts shows it at once.
 *
 * Files: a PDF's first page or a text file's first lines. A stored file never
 * changes (its digest is its address), so each is asked for once.
 */
import { rightlane, type RightlaneMediaPreview } from "$shared/ipc/rightlane";

export type { RightlaneMediaPreview };

const MAX_SRC = 400 * 1024;
const JPEG = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/u;
const KEEP = 48;

/** A native picture admitted only as a bounded base64 JPEG. */
export function admitPicture(src: unknown): string | null {
  return typeof src === "string" && src.length <= MAX_SRC && JPEG.test(src) ? src : null;
}

/** A native preview admitted only in its two shapes, bounded. */
export function admitMediaPreview(value: unknown): RightlaneMediaPreview | null {
  if (!value || typeof value !== "object") return null;
  const preview = value as { kind?: unknown; src?: unknown; text?: unknown };
  if (preview.kind === "picture") {
    const src = admitPicture(preview.src);
    return src ? { kind: "picture", src } : null;
  }
  if (preview.kind === "text" && typeof preview.text === "string" && preview.text.trim())
    return { kind: "text", text: preview.text.slice(0, 4000) };
  return null;
}

/** Least recently used first; a bounded map of what was last seen. */
function remember<K, V>(map: Map<K, V>, key: K, value: V) {
  map.delete(key);
  map.set(key, value);
  while (map.size > KEEP) map.delete(map.keys().next().value as K);
}

const tabs = new Map<string, string>();

/** The picture of a tab last seen, if any. */
export function heldTabPreview(tab: string): string | null {
  return tabs.get(tab) ?? null;
}

/** Asks for a tab's picture; the newest one known, which may be the one already held. */
export async function tabPreview(tab: string): Promise<string | null> {
  let src: string | null = null;
  try {
    src = admitPicture(await rightlane.workTabPreview(tab));
  } catch {
    /* Outside the app, or the shell is busy: the card keeps what it has. */
  }
  if (src) remember(tabs, tab, src);
  return src ?? heldTabPreview(tab);
}

/** After a miss the capture is queued: ask again at these delays, then on the slow beat. */
export const TAB_RETRY_MS = [700, 1800, 4000] as const;
/** While a card stays on the canvas, its page is looked at again this often. */
export const TAB_REFRESH_MS = 45_000;

const media = new Map<string, Promise<RightlaneMediaPreview | null>>();

/** A file's preview, asked for once per stored file. */
export function mediaPreview(
  profile: string,
  resource: string,
  digest: string,
): Promise<RightlaneMediaPreview | null> {
  const key = `${profile}/${digest}`;
  const held = media.get(key);
  if (held) return held;
  const asked = rightlane
    .mediaPreview(profile, resource)
    .then(admitMediaPreview)
    .catch(() => null)
    .then((preview) => {
      // A miss may be a busy store; let a later card ask again.
      if (!preview) media.delete(key);
      return preview;
    });
  remember(media, key, asked);
  return asked;
}

export type TextLine = {
  kind: "heading" | "item" | "quote" | "code" | "text" | "blank";
  text: string;
};

/**
 * A text file's first lines, read the way a page shows them: Markdown's
 * headings, list items and quotes keep their weight, their marks do not.
 * Plain text keeps every line as it is.
 */
export function textLines(text: string, markdown: boolean, max = 18): TextLine[] {
  const lines: TextLine[] = [];
  let fenced = false;
  for (const raw of text.split("\n")) {
    if (lines.length >= max) break;
    if (!markdown) {
      lines.push(raw.trim() ? { kind: "text", text: raw } : { kind: "blank", text: "" });
      continue;
    }
    if (/^\s*(```|~~~)/u.test(raw)) {
      fenced = !fenced;
      continue;
    }
    if (fenced) {
      lines.push({ kind: "code", text: raw });
      continue;
    }
    const line = raw.trim();
    if (!line) {
      if (lines.length && lines.at(-1)?.kind !== "blank") lines.push({ kind: "blank", text: "" });
      continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/u.test(line)) continue;
    const heading = /^#{1,6}\s+(.*)$/u.exec(line);
    if (heading) {
      lines.push({ kind: "heading", text: inline(heading[1] ?? "") });
      continue;
    }
    const item = /^(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?(.*)$/u.exec(line);
    if (item) {
      lines.push({ kind: "item", text: inline(item[1] ?? "") });
      continue;
    }
    const quote = /^>\s?(.*)$/u.exec(line);
    if (quote) {
      lines.push({ kind: "quote", text: inline(quote[1] ?? "") });
      continue;
    }
    lines.push({ kind: "text", text: inline(line) });
  }
  while (lines.at(-1)?.kind === "blank") lines.pop();
  return lines;
}

/** Inline Markdown as its words: links by their text, emphasis and code without marks. */
function inline(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/gu, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/gu, "$1")
    .replace(/(\*\*|__)(.+?)\1/gu, "$2")
    .replace(/(^|[^\w*])[*_]([^*_]+)[*_](?=[^\w*]|$)/gu, "$1$2")
    .replace(/`([^`]+)`/gu, "$1")
    .replace(/<[^>]+>/gu, "");
}

/** Whether a file's name says it is Markdown. */
export function isMarkdown(name: string): boolean {
  return /\.(md|markdown|mdown|mkd)$/iu.test(name.trim());
}
