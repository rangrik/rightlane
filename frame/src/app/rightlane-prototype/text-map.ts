import type { QuoteAnchor } from "$domain/rightlane";
import { anchorAt, locate } from "$domain/rightlane";

/**
 * The page's text as one string, and where each character lives in the DOM.
 * Whitespace is squashed the way quote anchors squash it, and each block
 * element starts a new line, so offsets in the string map back to a node.
 * In the app the page reader does this inside the page; the prototype's
 * sample pages are its own DOM.
 */
interface TextMap {
  text: string;
  nodes: Array<{ node: Text; offset: number }>;
}

const BLOCK = /^(P|LI|H1|H2|H3|BLOCKQUOTE|DIV|SECTION|ARTICLE|FIGCAPTION)$/u;

function build(root: HTMLElement): TextMap {
  let text = "";
  const nodes: TextMap["nodes"] = [];
  let lastBlock: Element | null = null;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) =>
      node.parentElement?.closest("[data-no-quote]")
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT,
  });
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const textNode = node as Text;
    let block: Element | null = textNode.parentElement;
    while (block && block !== root && !BLOCK.test(block.tagName)) block = block.parentElement;
    if (lastBlock && block !== lastBlock && text && !text.endsWith(" ")) {
      text += " ";
      nodes.push({ node: textNode, offset: 0 });
    }
    lastBlock = block;
    const value = textNode.data;
    for (let i = 0; i < value.length; i++) {
      const char = /\s/u.test(value[i] ?? "") ? " " : (value[i] ?? "");
      if (char === " " && (text.endsWith(" ") || !text)) continue;
      text += char;
      nodes.push({ node: textNode, offset: i });
    }
  }
  return { text, nodes };
}

function offsetOf(map: TextMap, node: Node, offset: number): number {
  // The first mapped character at or after (node, offset).
  for (let i = 0; i < map.nodes.length; i++) {
    const entry = map.nodes[i];
    if (!entry) continue;
    if (entry.node === node && entry.offset >= offset) return i;
    const position = entry.node.compareDocumentPosition(node);
    if (entry.node !== node && position & Node.DOCUMENT_POSITION_PRECEDING) return i;
  }
  return map.text.length;
}

/** The selected passage inside `root`, as a quote anchor. */
export function selectionAnchor(root: HTMLElement): QuoteAnchor | null {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.commonAncestorContainer)) return null;
  const map = build(root);
  const start = offsetOf(map, range.startContainer, range.startOffset);
  let end = offsetOf(map, range.endContainer, range.endOffset);
  if (end <= start) end = Math.min(map.text.length, start + range.toString().length);
  return anchorAt(map.text, start, end);
}

/** A DOM range for the anchor, or null when the passage is gone. */
export function rangeFor(root: HTMLElement, anchor: QuoteAnchor): Range | null {
  const map = build(root);
  const found = locate(anchor, map.text);
  if (!found) return null;
  const first = map.nodes[found.start];
  const last = map.nodes[found.end - 1];
  if (!first || !last) return null;
  const range = document.createRange();
  range.setStart(first.node, first.offset);
  range.setEnd(last.node, last.offset + 1);
  return range;
}

/** The page's text, squashed, for Echo and "whole page". */
export function pageTextOf(root: HTMLElement): string {
  return build(root).text;
}

/** Paints ranges with a named CSS highlight, where the browser supports it. */
export function paint(name: string, ranges: Range[]) {
  if (typeof CSS === "undefined" || !("highlights" in CSS)) return;
  if (ranges.length) CSS.highlights.set(name, new Highlight(...ranges));
  else CSS.highlights.delete(name);
}
