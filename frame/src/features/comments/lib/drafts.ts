/** Unsent comment text for each source, kept while the document lives, so
 *  switching tabs or closing the tool does not lose it. Not reactive: the view
 *  reads it when its source changes. Bounded so a long session stays small. */
const MAX_DRAFTS = 50;
const kept = new Map<string, string>();

export const drafts = {
  get: (key: string) => kept.get(key),
  set(key: string, text: string) {
    kept.delete(key);
    if (!text) return;
    kept.set(key, text);
    if (kept.size > MAX_DRAFTS) kept.delete(kept.keys().next().value!);
  },
};
