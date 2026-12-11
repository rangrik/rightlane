import { commands } from "$shared/ipc/bindings";
import { cleanQuote, pageKey, type CommentSource } from "./format";

/**
 * What the Comments tool needs from whatever is being read: which source it is,
 * the text selected in it, and a way to show a passage again. A browser tab is
 * the one provider today; an in-app file preview can implement the same three.
 */
export type SelectionProvider = {
  source(): CommentSource | null;
  readSelection(): Promise<string | null>;
  reveal(quote: string): Promise<boolean>;
};

type Tab = { id: string; url?: string | null; title?: string | null };

function pageSource(tab: Tab | null | undefined): CommentSource | null {
  const key = pageKey(tab?.url);
  return tab && key ? { kind: "page", key, title: tab.title ?? "" } : null;
}

/** The browser tab in front, read through the native page reader. */
export function tabProvider(tab: Tab | null | undefined): SelectionProvider {
  const source = pageSource(tab);
  return {
    source: () => source,
    async readSelection() {
      if (!tab || !source) return null;
      try {
        const text = await commands.rightlaneCommentSelection(tab.id);
        const quote = text ? cleanQuote(text) : "";
        return quote || null;
      } catch {
        return null;
      }
    },
    async reveal(quote: string) {
      if (!tab || !source || !quote) return false;
      try {
        return await commands.rightlaneCommentReveal(tab.id, quote.replace(/…$/u, ""));
      } catch {
        return false;
      }
    },
  };
}
