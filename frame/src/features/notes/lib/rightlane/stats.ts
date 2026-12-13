// Right Lane: how long a note is, for the line under the note's bar.

/** Words in a note's Markdown, not counting its syntax. */
export function wordCount(markdown: string): number {
  const prose = markdown
    .replace(/^---\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)\s*$/mu, " ")
    .replace(/\]\([^)]*\)/gu, "]")
    .replace(/[#*_~`>|=[\]-]+/gu, " ");
  return prose.match(/[\p{L}\p{N}][\p{L}\p{N}'’]*/gu)?.length ?? 0;
}

/** Minutes to read at about 230 words a minute, at least one. */
export function readingMinutes(words: number): number {
  return Math.max(1, Math.round(words / 230));
}
