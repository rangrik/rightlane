/** Plain-word matching for recall that needs no model: Echo and "you asked this before". */

const STOP = new Set(
  (
    "the and for are but not you your yours with this that these those from have has had was were " +
    "will would could should can its it's into onto over under about than then them they their there " +
    "what when where which who whom why how all any each some more most other such only own same so " +
    "too very just also our ours out off our use used using does did doing done been being get got " +
    "one two may might must shall let lets via per like make made say said see seen want need know " +
    "think thing things way ways yes no not now new say again ask asked please tell me my mine i'm i've"
  ).split(" "),
);

/** Lower-case content words of three letters or more, singularised crudely. */
function words(text: string): string[] {
  const found = text.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'-]*/gu) ?? [];
  return found
    .map((word) => word.replace(/'s$/u, ""))
    .filter((word) => word.length >= 3 && !STOP.has(word))
    .map((word) =>
      word.length > 4 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word,
    );
}

export function wordSet(text: string): Set<string> {
  return new Set(words(text));
}

/** Shared words, longest first, so a reason names the most telling one. */
export function shared(a: Set<string>, b: Set<string>): string[] {
  return [...a].filter((word) => b.has(word)).sort((x, y) => y.length - x.length);
}

/** How much of `a` is found in `b`, 0 to 1: a short question inside a longer one counts. */
export function cover(a: Set<string>, b: Set<string>): number {
  if (!a.size) return 0;
  let both = 0;
  for (const word of a) if (b.has(word)) both++;
  return both / a.size;
}
