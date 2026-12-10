import type { QuoteAnchor } from "./types";

/** Words kept either side of a quote, enough to tell repeats apart. */
const CONTEXT = 32;

const squash = (text: string) => text.replace(/\s+/gu, " ");

/** An anchor for `text.slice(start, end)`, with a little of its surroundings. */
export function anchorAt(text: string, start: number, end: number): QuoteAnchor | null {
  const exact = squash(text.slice(start, end)).trim();
  if (!exact) return null;
  return {
    exact,
    prefix: squash(text.slice(Math.max(0, start - CONTEXT), start)).trimStart(),
    suffix: squash(text.slice(end, end + CONTEXT)).trimEnd(),
  };
}

/** How many characters of `a`'s end match `b`'s end. */
function tailMatch(a: string, b: string) {
  let n = 0;
  while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++;
  return n;
}

function headMatch(a: string, b: string) {
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  return n;
}

/**
 * Finds an anchor again in `text` (whitespace-normalised), choosing among
 * repeats by how well the surrounding words still match. Null when the
 * passage is gone, so a card can say so rather than point at the wrong place.
 */
export function locate(anchor: QuoteAnchor, text: string): { start: number; end: number } | null {
  const flat = squash(text);
  let best: { start: number; end: number; fit: number } | null = null;
  for (let at = flat.indexOf(anchor.exact); at !== -1; at = flat.indexOf(anchor.exact, at + 1)) {
    const before = flat.slice(Math.max(0, at - CONTEXT - 4), at);
    const after = flat.slice(at + anchor.exact.length, at + anchor.exact.length + CONTEXT + 4);
    const fit =
      tailMatch(before.trimEnd(), anchor.prefix.trimEnd()) +
      headMatch(after.trimStart(), anchor.suffix.trimStart());
    if (!best || fit > best.fit) best = { start: at, end: at + anchor.exact.length, fit };
  }
  return best && { start: best.start, end: best.end };
}
