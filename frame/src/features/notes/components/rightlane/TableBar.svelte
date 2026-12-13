<!-- Right Lane: the controls over a table while the caret is in it. -->
<script lang="ts">
  import type { Editor } from "@tiptap/core";
  import type { EditorState, Transaction } from "@tiptap/pm/state";
  import { tick } from "svelte";
  import {
    addColumnAfter,
    addColumnBefore,
    addRowAfter,
    addRowBefore,
    deleteColumn,
    deleteRow,
    deleteTable,
    selectedRect,
  } from "@tiptap/pm/tables";
  import Icon from "$shared/ui/Icon";
  import Delete02Icon from "@hugeicons/core-free-icons/Delete02Icon";
  import MoreHorizontalIcon from "@hugeicons/core-free-icons/MoreHorizontalIcon";
  import InsertColumnLeftIcon from "@hugeicons/core-free-icons/InsertColumnLeftIcon";
  import InsertColumnRightIcon from "@hugeicons/core-free-icons/InsertColumnRightIcon";
  import InsertRowDownIcon from "@hugeicons/core-free-icons/InsertRowDownIcon";
  import InsertRowUpIcon from "@hugeicons/core-free-icons/InsertRowUpIcon";
  import ColumnDeleteIcon from "@hugeicons/core-free-icons/ColumnDeleteIcon";
  import RowDeleteIcon from "@hugeicons/core-free-icons/RowDeleteIcon";
  import TextAlignCenterIcon from "@hugeicons/core-free-icons/TextAlignCenterIcon";
  import TextAlignLeftIcon from "@hugeicons/core-free-icons/TextAlignLeftIcon";
  import TextAlignRightIcon from "@hugeicons/core-free-icons/TextAlignRightIcon";
  import * as m from "$shared/i18n/messages";
  import { portal } from "../../lib/editor/portal";
  import { boundsOf } from "../../lib/editor/placement";

  let { editor, revision }: { editor: Editor; revision: number } = $props();

  type Command = (state: EditorState, dispatch?: (tr: Transaction) => void) => boolean;

  let bar = $state<HTMLDivElement>();
  let more = $state(false);
  let position = $state<{ left: number; top: number } | null>(null);

  /** The table's own column alignment, read from its header cell. */
  let align = $derived.by(() => {
    void revision;
    try {
      const rect = selectedRect(editor.state);
      const header = rect.table.child(0).child(rect.left);
      return (header.attrs.align as string | null) ?? null;
    } catch {
      return null;
    }
  });

  function tableElement(): HTMLElement | null {
    const { from } = editor.state.selection;
    const at = editor.view.domAtPos(from).node;
    const element = at instanceof HTMLElement ? at : at.parentElement;
    return element?.closest<HTMLElement>(".note-table") ?? null;
  }

  function reposition() {
    const table = tableElement();
    if (!table || !bar) return;
    const box = table.getBoundingClientRect();
    const bounds = boundsOf(editor.view.dom);
    const width = bar.offsetWidth;
    const above = box.top - bar.offsetHeight - 6;
    // Over the table's right end, clear of the heading above it.
    position = {
      left: Math.round(Math.max(bounds.left, Math.min(box.right - width, bounds.right - width))),
      top: Math.round(above >= bounds.top ? above : Math.min(box.bottom + 6, bounds.bottom - 34)),
    };
  }

  $effect(() => {
    void revision;
    void tick().then(reposition);
  });

  $effect(() => {
    const again = () => reposition();
    window.addEventListener("scroll", again, { capture: true, passive: true });
    window.addEventListener("resize", again);
    return () => {
      window.removeEventListener("scroll", again, { capture: true });
      window.removeEventListener("resize", again);
    };
  });

  function run(command: Command) {
    more = false;
    command(editor.state, editor.view.dispatch);
    editor.view.focus();
  }

  /** Aligns the caret's column, every row of it. */
  function alignColumn(side: "left" | "center" | "right") {
    const next = align === side ? null : side;
    const rect = selectedRect(editor.state);
    const tr = editor.state.tr;
    for (let row = 0; row < rect.map.height; row++) {
      const pos = rect.tableStart + rect.map.map[row * rect.map.width + rect.left]!;
      const cell = tr.doc.nodeAt(pos);
      if (cell) tr.setNodeMarkup(pos, undefined, { ...cell.attrs, align: next });
    }
    editor.view.dispatch(tr);
    editor.view.focus();
  }

  type Action = { label: () => string; icon: typeof Delete02Icon; command: Command };
  const adds: Action[] = [
    { label: m.rightlane_note_row_below, icon: InsertRowDownIcon, command: addRowAfter },
    { label: m.rightlane_note_column_right, icon: InsertColumnRightIcon, command: addColumnAfter },
  ];
  const extra: Action[] = [
    { label: m.rightlane_note_row_above, icon: InsertRowUpIcon, command: addRowBefore },
    { label: m.rightlane_note_column_left, icon: InsertColumnLeftIcon, command: addColumnBefore },
  ];
  const removals: Action[] = [
    { label: m.rightlane_note_row_delete, icon: RowDeleteIcon, command: deleteRow },
    { label: m.rightlane_note_column_delete, icon: ColumnDeleteIcon, command: deleteColumn },
    { label: m.rightlane_note_table_delete, icon: Delete02Icon, command: deleteTable },
  ];
  const sides = [
    { side: "left", label: m.rightlane_note_align_left, icon: TextAlignLeftIcon },
    { side: "center", label: m.rightlane_note_align_center, icon: TextAlignCenterIcon },
    { side: "right", label: m.rightlane_note_align_right, icon: TextAlignRightIcon },
  ] as const;
</script>

<!-- Pressing a control keeps focus, and the caret, in the table. -->
<div
  bind:this={bar}
  use:portal
  class="note-table-bar"
  role="toolbar"
  aria-label={m.rightlane_note_table()}
  tabindex="-1"
  style:left="{position?.left ?? -9999}px"
  style:top="{position?.top ?? -9999}px"
  onmousedown={(event) => event.preventDefault()}
>
  {#each adds as action (action.label)}
    <button
      type="button"
      class="table-button labelled"
      title={action.label()}
      onclick={() => run(action.command)}
      ><Icon icon={action.icon} size={15} /><span>{action.label()}</span></button
    >
  {/each}
  <span class="table-rule" aria-hidden="true"></span>
  {#each sides as entry (entry.side)}
    <button
      type="button"
      class="table-button"
      aria-label={entry.label()}
      title={entry.label()}
      aria-pressed={align === entry.side}
      onclick={() => alignColumn(entry.side)}><Icon icon={entry.icon} size={15} /></button
    >
  {/each}
  <span class="table-rule" aria-hidden="true"></span>
  <button
    type="button"
    class="table-button"
    aria-label={m.rightlane_note_table_more()}
    title={m.rightlane_note_table_more()}
    aria-expanded={more}
    onclick={() => (more = !more)}><Icon icon={MoreHorizontalIcon} size={15} /></button
  >
  {#if more}
    <div class="table-more" role="group" aria-label={m.rightlane_note_table_more()}>
      {#each extra as action (action.label)}
        <button type="button" class="table-item" onclick={() => run(action.command)}
          ><Icon icon={action.icon} size={15} /><span>{action.label()}</span></button
        >
      {/each}
      <span class="table-separator" aria-hidden="true"></span>
      {#each removals as action (action.label)}
        <button
          type="button"
          class="table-item"
          class:danger={action.command === deleteTable}
          onclick={() => run(action.command)}
          ><Icon icon={action.icon} size={15} /><span>{action.label()}</span></button
        >
      {/each}
    </div>
  {/if}
</div>

<style>
  .note-table-bar {
    position: fixed;
    z-index: 55;
    display: flex;
    align-items: center;
    gap: 1px;
    box-sizing: border-box;
    height: 32px;
    padding: 3px;
    border-radius: var(--radius-control);
    background: var(--color-float);
    box-shadow: var(--shadow-float);
    animation: table-bar-in var(--motion-fast) var(--ease-out);
  }

  @keyframes table-bar-in {
    from {
      opacity: 0;
    }
  }

  .table-button {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    border: 0;
    border-radius: var(--radius-inset);
    background: transparent;
    color: var(--color-muted);
    cursor: default;
    transition: background-color var(--motion-instant) var(--ease-smooth);
  }

  .table-button:hover,
  .table-button[aria-pressed="true"] {
    background: var(--color-fill);
    color: var(--color-text);
  }

  .table-button.labelled {
    display: flex;
    gap: 5px;
    width: auto;
    padding-inline: 7px 9px;
    font: inherit;
    font-size: var(--text-label);
  }

  .table-more {
    position: absolute;
    inset-block-start: calc(100% + 4px);
    inset-inline-end: 0;
    display: flex;
    flex-direction: column;
    min-width: 180px;
    padding: 4px;
    border-radius: var(--radius-control);
    background: var(--color-float);
    box-shadow: var(--shadow-float);
  }

  .table-item {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 28px;
    padding-inline: 8px;
    border: 0;
    border-radius: var(--radius-inset);
    background: transparent;
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-body);
    text-align: start;
    cursor: default;
  }

  .table-item:hover {
    background: var(--color-fill);
  }

  .table-item.danger {
    color: var(--color-danger);
  }

  .table-separator {
    height: 1px;
    margin: 4px 6px;
    background: var(--color-border);
  }

  .table-button:focus-visible {
    outline: 2px solid var(--color-ring);
    outline-offset: -2px;
  }

  .table-rule {
    width: 1px;
    height: 16px;
    margin-inline: 3px;
    background: var(--color-border);
  }
</style>
