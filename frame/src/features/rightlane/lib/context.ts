import { getContext, setContext } from "svelte";
import type { QuoteAnchor, RightLane, SourceRef } from "$domain/rightlane";

/**
 * What Right Lane needs from the page in front of the person. In the app this
 * is the page reader behind Ask Zephium (selection, highlight, readout); the
 * prototype answers from its sample pages.
 */
export interface PageBridge {
  /** The page in front of the person, if it is a web page or document. */
  source(): SourceRef | null;
  /** The selected passage as an anchor, or null when nothing is selected. */
  selection(): QuoteAnchor | null;
  /** Scrolls to a quote and marks it briefly; false when it is gone from the page. */
  reveal(quote: QuoteAnchor): boolean;
  /** The page's headings and text, for Echo and for "send the whole page". */
  text(): string;
}

/** Right Lane's own pages, shown in the page area like any other page. */
export type RightLaneView = "bank" | "brief" | "ends" | "desk";

/** Things the shell does for Right Lane's views: open, focus and show. */
export interface Shell {
  openUrl(url: string): void;
  /** Opens the card's page with Margin beside it, the card in view. */
  openCard(cardId: string): void;
  /** Opens one of Right Lane's pages; `id` picks a note, task or entry in it. */
  openView(view: RightLaneView, id?: string): void;
  toast(message: string, undo?: () => void): void;
}

interface Context {
  store: RightLane;
  page: PageBridge;
  shell: Shell;
}

const KEY = Symbol("rightlane");

export function provideRightLane(context: Context) {
  setContext(KEY, context);
}

export function useRightLane(): Context {
  const context = getContext<Context | undefined>(KEY);
  if (!context) throw new Error("Right Lane views need provideRightLane above them");
  return context;
}
