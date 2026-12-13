// Right Lane: what the notes editor does beyond Zephium's own behaviour
// (rightlane/README.md, "Notes"): table editing, clickable #tags, folding
// the section under a heading, and moving blocks with the keyboard.
import { Extension, type Editor } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import {
  Plugin,
  PluginKey,
  TextSelection,
  type EditorState,
  type Transaction,
} from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import {
  TableMap,
  addRowAfter,
  goToNextCell,
  isInTable,
  selectedRect,
  tableEditing,
} from "@tiptap/pm/tables";

type Dispatch = ((tr: Transaction) => void) | undefined;

// ---------------------------------------------------------------- tables

/** The first row of a GitHub table is its header, and only that row. */
function normalizeTables(state: EditorState): Transaction | null {
  const { tableHeader, tableCell } = state.schema.nodes;
  if (!tableHeader || !tableCell) return null;
  let tr: Transaction | null = null;
  state.doc.descendants((node, pos) => {
    if (node.type.name !== "table") return node.isBlock && node.type.name !== "table";
    node.forEach((row, rowOffset, rowIndex) => {
      row.forEach((cell, cellOffset) => {
        const type = rowIndex === 0 ? tableHeader : tableCell;
        if (cell.type === type) return;
        tr ??= state.tr;
        tr.setNodeMarkup(pos + 1 + rowOffset + 1 + cellOffset, type, cell.attrs);
      });
    });
    return false;
  });
  return tr;
}

/** The caret's position inside the cell at `row`, `column` of the table
 *  that starts at `tableStart` in `doc`. */
function cellCaret(doc: Node, tableStart: number, row: number, column: number): number {
  const map = TableMap.get(doc.nodeAt(tableStart - 1)!);
  return tableStart + map.map[map.width * row + column]! + 2;
}

/** Steps that add a row under the last one, for one undoable transaction. */
function withRowAdded(state: EditorState): Transaction {
  const tr = state.tr;
  addRowAfter(state, (added) => added.steps.forEach((step) => tr.step(step)));
  return tr;
}

/** Enter moves down a column, adding a row at the bottom, as a sheet does. */
function nextRow(state: EditorState, dispatch: Dispatch): boolean {
  if (!isInTable(state)) return false;
  if (!dispatch) return true;
  const rect = selectedRect(state);
  const tr = rect.bottom >= rect.map.height ? withRowAdded(state) : state.tr;
  const caret = cellCaret(tr.doc, rect.tableStart, rect.bottom, rect.left);
  dispatch(tr.setSelection(TextSelection.create(tr.doc, caret)).scrollIntoView());
  return true;
}

/** Tab at the last cell adds a row, then moves into it. */
function nextCell(state: EditorState, dispatch: Dispatch): boolean {
  if (!isInTable(state)) return false;
  if (goToNextCell(1)(state, dispatch)) return true;
  if (!dispatch) return true;
  const rect = selectedRect(state);
  const tr = withRowAdded(state);
  const caret = cellCaret(tr.doc, rect.tableStart, rect.map.height, 0);
  dispatch(tr.setSelection(TextSelection.create(tr.doc, caret)).scrollIntoView());
  return true;
}

/** Mod-Enter leaves a table for a new line under it. */
function leaveTable(state: EditorState, dispatch: Dispatch): boolean {
  if (!isInTable(state)) return false;
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    if ($from.node(depth).type.name !== "table") continue;
    const after = $from.after(depth);
    if (dispatch) {
      const tr = state.tr.insert(after, state.schema.nodes.paragraph!.create());
      dispatch(tr.setSelection(TextSelection.create(tr.doc, after + 1)).scrollIntoView());
    }
    return true;
  }
  return false;
}

/** A new table: a header and two rows of `columns` empty cells. */
function emptyTable(editor: Editor, columns = 3, rows = 2): Node {
  const { schema } = editor;
  const row = (type: "tableHeader" | "tableCell") =>
    schema.nodes.tableRow!.create(
      null,
      Array.from({ length: columns }, () =>
        schema.nodes[type]!.create(null, schema.nodes.paragraph!.create()),
      ),
    );
  return schema.nodes.table!.create(null, [
    row("tableHeader"),
    ...Array.from({ length: rows }, () => row("tableCell")),
  ]);
}

/** Replaces the current empty line with a table, the caret in its first cell. */
export function insertTable(editor: Editor): boolean {
  const { state } = editor;
  const { $from } = state.selection;
  const table = emptyTable(editor);
  const empty = $from.parent.type.name === "paragraph" && $from.parent.content.size === 0;
  const tr = state.tr;
  let at: number;
  if (empty && $from.depth === 1) {
    at = $from.before(1);
    tr.replaceWith(at, $from.after(1), table);
  } else {
    at = $from.after(1);
    tr.insert(at, table);
  }
  tr.setSelection(TextSelection.create(tr.doc, at + 4));
  editor.view.dispatch(tr.scrollIntoView());
  editor.view.focus();
  return true;
}

// ------------------------------------------------------------------ tags

/** `#word`, starting with a letter, not inside a word, link or code. */
const TAG = /(^|[^\p{L}\p{N}_&/#\]])#([\p{L}_][\p{L}\p{N}_/-]*[\p{L}\p{N}_]|[\p{L}_])/gu;

function tagDecorations(doc: Node): DecorationSet {
  const decorations: Decoration[] = [];
  doc.descendants((node, pos, parent) => {
    if (node.type.spec.code) return false;
    if (!node.isText || parent?.type.spec.code) return true;
    if (node.marks.some((mark) => mark.type.name === "code" || mark.type.name === "link"))
      return true;
    TAG.lastIndex = 0;
    for (let match = TAG.exec(node.text!); match; match = TAG.exec(node.text!)) {
      const from = pos + match.index + match[1]!.length;
      const to = from + 1 + match[2]!.length;
      decorations.push(Decoration.inline(from, to, { class: "note-tag", "data-tag": match[2]! }));
    }
    return true;
  });
  return DecorationSet.create(doc, decorations);
}

const tagKey = new PluginKey<DecorationSet>("rightlaneTags");

function tags(): Plugin<DecorationSet> {
  return new Plugin<DecorationSet>({
    key: tagKey,
    state: {
      init: (_config, state) => tagDecorations(state.doc),
      apply: (tr, previous) => (tr.docChanged ? tagDecorations(tr.doc) : previous),
    },
    props: {
      decorations: (state) => tagKey.getState(state),
    },
  });
}

// --------------------------------------------------------------- folding

type FoldState = { folded: number[]; decorations: DecorationSet };

const foldKey = new PluginKey<FoldState>("rightlaneFold");

/** The top-level blocks a folded heading at `index` hides: everything up to
 *  the next heading of its level or higher. */
function sectionEnd(doc: Node, index: number): number {
  const level = Number(doc.child(index).attrs.level);
  let end = index + 1;
  while (end < doc.childCount) {
    const next = doc.child(end);
    if (next.type.name === "heading" && Number(next.attrs.level) <= level) break;
    end++;
  }
  return end;
}

function foldDecorations(doc: Node, folded: number[], labels: FoldLabels): DecorationSet {
  const decorations: Decoration[] = [];
  const closed = new Set(folded);
  let hiddenUntil = -1;
  let pos = 0;
  for (let index = 0; index < doc.childCount; index++) {
    const child = doc.child(index);
    const start = pos;
    pos += child.nodeSize;
    if (index < hiddenUntil) {
      decorations.push(Decoration.node(start, pos, { class: "note-folded-away" }));
      continue;
    }
    // The note's title holds the whole note; it does not fold.
    if (child.type.name !== "heading" || index === 0) continue;
    const isFolded = closed.has(start);
    const end = sectionEnd(doc, index);
    if (end === index + 1 && !isFolded) {
      decorations.push(Decoration.node(start, pos, { "data-section": "empty" }));
    }
    decorations.push(
      Decoration.widget(start + 1, () => foldButton(start, isFolded, labels), {
        side: -1,
        key: `fold-${start}-${isFolded}`,
        ignoreSelection: true,
      }),
    );
    if (isFolded) {
      decorations.push(Decoration.node(start, pos, { class: "note-folded" }));
      hiddenUntil = end;
    }
  }
  return DecorationSet.create(doc, decorations);
}

type FoldLabels = { fold: string; unfold: string };

function foldButton(pos: number, folded: boolean, labels: FoldLabels): HTMLElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "note-fold";
  button.contentEditable = "false";
  button.tabIndex = -1;
  button.dataset.foldAt = String(pos);
  button.setAttribute("aria-expanded", String(!folded));
  button.setAttribute("aria-label", folded ? labels.unfold : labels.fold);
  button.title = folded ? labels.unfold : labels.fold;
  return button;
}

function toggleFold(state: EditorState, pos: number): Transaction {
  return state.tr.setMeta(foldKey, { toggle: pos });
}

function folding(labels: FoldLabels): Plugin<FoldState> {
  return new Plugin<FoldState>({
    key: foldKey,
    state: {
      init: (_config, state) => ({
        folded: [],
        decorations: foldDecorations(state.doc, [], labels),
      }),
      apply(tr, previous, _old, state) {
        const meta = tr.getMeta(foldKey) as { toggle?: number; all?: boolean } | undefined;
        let folded = previous.folded
          .map((pos) => tr.mapping.mapResult(pos, 1))
          .filter((result) => !result.deleted)
          .map((result) => result.pos)
          .filter((pos) => state.doc.nodeAt(pos)?.type.name === "heading");
        if (meta?.toggle !== undefined)
          folded = folded.includes(meta.toggle)
            ? folded.filter((pos) => pos !== meta.toggle)
            : [...folded, meta.toggle];
        if (meta?.all === false) folded = [];
        // A caret that lands in a folded section opens it.
        if (tr.selectionSet || tr.docChanged) {
          const head = state.selection.head;
          folded = folded.filter((pos) => {
            const $pos = state.doc.resolve(pos);
            const index = $pos.index(0);
            const end = sectionEnd(state.doc, index);
            const from = pos + state.doc.child(index).nodeSize;
            const to = state.doc.resolve(0).posAtIndex(end);
            return head < from || head > to;
          });
        }
        const same =
          folded.length === previous.folded.length &&
          folded.every((pos, index) => pos === previous.folded[index]);
        if (same && !tr.docChanged) return previous;
        return { folded, decorations: foldDecorations(state.doc, folded, labels) };
      },
    },
    props: {
      decorations: (state) => foldKey.getState(state)?.decorations,
      handleDOMEvents: {
        mousedown(view, event) {
          const button = (event.target as HTMLElement).closest<HTMLElement>("[data-fold-at]");
          if (!button) return false;
          event.preventDefault();
          view.dispatch(toggleFold(view.state, Number(button.dataset.foldAt)));
          return true;
        },
      },
    },
  });
}

// ----------------------------------------------------------- moving blocks

/** Moves the list item, or the top-level block, holding the caret up or
 *  down past its neighbour, keeping the caret where it was in it. */
export function moveBlock(state: EditorState, dispatch: Dispatch, direction: -1 | 1): boolean {
  const { $from, from, to } = state.selection;
  if ($from.depth < 1) return false;
  let depth = 1;
  for (let at = $from.depth; at > 0; at--) {
    if ($from.node(at).type.name === "listItem") {
      depth = at;
      break;
    }
  }
  const parent = $from.node(depth - 1);
  const index = $from.index(depth - 1);
  const target = index + direction;
  if (target < 0 || target >= parent.childCount) return false;
  if (!dispatch) return true;
  const node = $from.node(depth);
  const start = $from.before(depth);
  const sibling = parent.child(target);
  const tr = state.tr.delete(start, start + node.nodeSize);
  const landing = direction < 0 ? start - sibling.nodeSize : start + sibling.nodeSize;
  tr.insert(landing, node);
  const shift = landing - start;
  tr.setSelection(TextSelection.create(tr.doc, from + shift, to + shift));
  dispatch(tr.scrollIntoView());
  return true;
}

// -------------------------------------------------------------- extension

export type RightlaneBehaviourOptions = { fold: string; unfold: string };

export function rightlaneBehaviour(options: RightlaneBehaviourOptions) {
  return Extension.create({
    name: "rightlaneNoteBehaviour",
    // Ahead of the list item's Tab and Enter, which mean nothing in a cell.
    priority: 1100,
    addProseMirrorPlugins() {
      return [
        tableEditing({ allowTableNodeSelection: false }),
        new Plugin({ appendTransaction: (_trs, _old, state) => normalizeTables(state) }),
        tags(),
        folding(options),
      ];
    },
    addKeyboardShortcuts() {
      const run = (command: (state: EditorState, dispatch: Dispatch) => boolean) => () =>
        command(this.editor.state, this.editor.view.dispatch);
      return {
        Tab: run(nextCell),
        "Shift-Tab": () =>
          isInTable(this.editor.state) &&
          (goToNextCell(-1)(this.editor.state, this.editor.view.dispatch) || true),
        Enter: run(nextRow),
        "Mod-Enter": run(leaveTable),
        "Alt-Shift-ArrowUp": run((state, dispatch) => moveBlock(state, dispatch, -1)),
        "Alt-Shift-ArrowDown": run((state, dispatch) => moveBlock(state, dispatch, 1)),
      };
    },
  });
}
