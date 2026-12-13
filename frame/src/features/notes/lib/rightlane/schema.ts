// Right Lane: the nodes and marks behind highlights, callouts and tables
// (see markdown.ts for how each is written).
import { Extension, Mark, Node, mergeAttributes, type Extensions } from "@tiptap/core";

/** `==text==`. */
const Highlight = Mark.create({
  name: "highlight",
  // Outermost, so `==**a** b==` stays one highlight around its bold.
  priority: 1100,
  parseHTML() {
    return [{ tag: "mark" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["mark", mergeAttributes(HTMLAttributes, { class: "note-highlight" }), 0];
  },
  addKeyboardShortcuts() {
    return { "Mod-Alt-y": () => this.editor.commands.toggleMark(this.name) };
  },
});

/** `> [!kind] Title`, then the callout's own blocks. */
const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes() {
    return {
      kind: {
        default: "note",
        parseHTML: (element) => element.dataset.callout ?? "note",
        renderHTML: (attributes) => ({
          "data-callout": String(attributes.kind).toLowerCase(),
        }),
      },
      title: { default: null, rendered: false },
      /** `+` or `-` after the kind: Obsidian's folding, kept as written. */
      fold: { default: null, rendered: false },
    };
  },
  parseHTML() {
    return [{ tag: "aside[data-callout]" }];
  },
  renderHTML({ node, HTMLAttributes }) {
    const attributes = mergeAttributes(HTMLAttributes, { class: "note-callout" });
    const title = node.attrs.title ? String(node.attrs.title) : null;
    if (!title) return ["aside", attributes, ["div", { class: "note-callout-body" }, 0]];
    return [
      "aside",
      attributes,
      ["div", { class: "note-callout-title", contenteditable: "false" }, title],
      ["div", { class: "note-callout-body" }, 0],
    ];
  },
});

const align = {
  default: null,
  parseHTML: (element: HTMLElement) => element.style.textAlign || null,
  renderHTML: (attributes: Record<string, unknown>) =>
    attributes.align ? { style: `text-align: ${String(attributes.align)}` } : {},
};

const Table = Node.create({
  name: "table",
  group: "block",
  content: "tableRow+",
  isolating: true,
  parseHTML() {
    return [{ tag: "table" }];
  },
  renderHTML() {
    return ["div", { class: "note-table" }, ["table", ["tbody", 0]]];
  },
});

const TableRow = Node.create({
  name: "tableRow",
  content: "(tableHeader | tableCell)+",
  parseHTML() {
    return [{ tag: "tr" }];
  },
  renderHTML() {
    return ["tr", 0];
  },
});

/** What ProseMirror's table editing reads from every cell. GitHub tables
 *  have no spans, so these stay at their defaults and are never written. */
const spans = {
  colspan: { default: 1, rendered: false },
  rowspan: { default: 1, rendered: false },
  colwidth: { default: null, rendered: false },
};

/** GitHub cells hold one line of text, so each cell holds one paragraph. */
const TableCell = Node.create({
  name: "tableCell",
  content: "paragraph",
  isolating: true,
  addAttributes: () => ({ align, ...spans }),
  parseHTML() {
    return [{ tag: "td" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["td", HTMLAttributes, 0];
  },
});

const TableHeader = TableCell.extend({
  name: "tableHeader",
  parseHTML() {
    return [{ tag: "th" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["th", HTMLAttributes, 0];
  },
});

const ROLES: Record<string, string> = {
  table: "table",
  tableRow: "row",
  tableCell: "cell",
  tableHeader: "header_cell",
};

/** The roles ProseMirror's table editing reads from the schema. */
const TableRoles = Extension.create({
  name: "rightlaneTableRoles",
  extendNodeSchema(extension) {
    const role = ROLES[extension.name];
    return role ? { tableRole: role } : {};
  },
});

export function rightlaneSchemaExtensions(): Extensions {
  return [Highlight, Callout, Table, TableRow, TableCell, TableHeader, TableRoles];
}
