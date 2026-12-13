<!-- Right Lane: jump to any note by typing part of it, or make one. -->
<script lang="ts">
  import { onMount, tick } from "svelte";
  import type { NoteSession, NoteSummary } from "$domain/notes";
  import Icon from "$shared/ui/Icon";
  import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
  import Calendar03Icon from "@hugeicons/core-free-icons/Calendar03Icon";
  import Note01Icon from "@hugeicons/core-free-icons/Note01Icon";
  import Search01Icon from "@hugeicons/core-free-icons/Search01Icon";
  import * as m from "$shared/i18n/messages";
  import { dailyTemplate } from "../../lib/rightlane/daily";
  import { writeUnder } from "../../lib/rightlane/caret";

  let {
    session,
    onclose,
    ontoday,
  }: { session: NoteSession; onclose: () => void; ontoday: () => void } = $props();

  type Row = {
    id: string;
    label: string;
    detail?: string;
    icon: typeof Note01Icon;
    choose: () => void;
  };

  let field = $state<HTMLInputElement>();
  let query = $state("");
  let found = $state.raw<{ query: string; notes: NoteSummary[] } | null>(null);
  let highlighted = $state(0);
  /** Recent notes for the empty query, whatever the list is searching. */
  let recent = $state.raw<NoteSummary[]>([]);
  onMount(() => {
    void session.find("").then((notes) => (recent = notes));
  });
  const listId = `rl-quick-${Math.random().toString(36).slice(2)}`;

  $effect(() => {
    const words = query.trim();
    if (!words) return;
    let live = true;
    const timer = setTimeout(() => {
      void session.find(words).then((notes) => {
        if (live) found = { query: words, notes };
      });
    }, 60);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  });

  function close() {
    onclose();
  }

  let rows: Row[] = $derived.by(() => {
    const words = query.trim();
    const open = (note: NoteSummary): Row => ({
      id: note.id,
      label: note.title || m.note_untitled(),
      detail: note.preview || undefined,
      icon: Note01Icon,
      choose: () => {
        close();
        void session.open(note.id);
      },
    });
    if (!words)
      return [
        {
          id: "today",
          label: m.rightlane_note_today(),
          icon: Calendar03Icon,
          choose: () => {
            close();
            ontoday();
          },
        },
        ...recent.slice(0, 6).map(open),
      ];
    const notes = found?.query === words ? found.notes : [];
    const result = notes.slice(0, 12).map(open);
    if (!notes.some((note) => note.title.toLowerCase() === words.toLowerCase()))
      result.push({
        id: "create",
        label: m.note_link_create({ name: words }),
        icon: Add01Icon,
        choose: () => {
          close();
          void session
            .create(dailyTemplate(words))
            .then((made) => (made ? writeUnder(document, words) : undefined));
        },
      });
    return result;
  });

  $effect(() => {
    void rows;
    highlighted = Math.min(highlighted, Math.max(0, rows.length - 1));
  });

  function keydown(event: KeyboardEvent) {
    if (event.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      highlighted = (highlighted + 1) % Math.max(rows.length, 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      highlighted = (highlighted - 1 + rows.length) % Math.max(rows.length, 1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      rows[highlighted]?.choose();
    }
  }

  onMount(() => {
    void tick().then(() => field?.focus());
  });
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="rl-quick-scrim" onclick={close}></div>
<div class="rl-quick" role="dialog" aria-modal="true" aria-label={m.rightlane_note_jump()}>
  <div class="quick-field">
    <Icon icon={Search01Icon} size={16} />
    <input
      bind:this={field}
      bind:value={query}
      type="text"
      role="combobox"
      aria-expanded="true"
      aria-controls={listId}
      aria-activedescendant={rows[highlighted] ? `${listId}-${highlighted}` : undefined}
      spellcheck="false"
      autocomplete="off"
      placeholder={m.rightlane_note_jump_placeholder()}
      onkeydown={keydown}
    />
  </div>
  <ul id={listId} role="listbox" aria-label={m.rightlane_note_jump()}>
    {#each rows as row, index (row.id)}
      <li
        id="{listId}-{index}"
        role="option"
        aria-selected={index === highlighted}
        class:highlighted={index === highlighted}
        onmousemove={() => (highlighted = index)}
        onmousedown={(event) => event.preventDefault()}
        onclick={() => row.choose()}
        onkeydown={() => {}}
      >
        <Icon icon={row.icon} size={15} />
        <span class="row-label">{row.label}</span>
        {#if row.detail}<span class="row-detail">{row.detail}</span>{/if}
      </li>
    {/each}
    {#if !rows.length}<li class="quick-empty" role="presentation">
        {m.note_empty_search()}
      </li>{/if}
  </ul>
</div>

<style>
  .rl-quick-scrim {
    position: fixed;
    inset: 0;
    z-index: 70;
    background: color-mix(in oklab, var(--color-canvas) 55%, transparent);
    animation: quick-fade var(--motion-fast) var(--ease-out);
  }

  .rl-quick {
    position: fixed;
    inset-block-start: 14vh;
    inset-inline-start: 50%;
    z-index: 71;
    display: flex;
    flex-direction: column;
    width: min(560px, calc(100vw - 48px));
    max-height: 64vh;
    overflow: hidden;
    border-radius: var(--radius-control);
    background: var(--color-float);
    box-shadow: var(--shadow-float);
    translate: -50% 0;
    animation: quick-in var(--motion-fast) var(--ease-out);
  }

  @keyframes quick-fade {
    from {
      opacity: 0;
    }
  }

  @keyframes quick-in {
    from {
      opacity: 0;
      scale: 0.98;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .rl-quick {
      animation-name: quick-fade;
    }
  }

  .quick-field {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 12px 14px;
    border-block-end: 1px solid var(--color-border);
    color: var(--color-muted);
  }

  .quick-field input {
    flex: 1;
    min-width: 0;
    border: 0;
    background: transparent;
    color: var(--color-text);
    font: inherit;
    font-size: 15px;
    outline: none;
  }

  ul {
    margin: 0;
    padding: 6px;
    overflow-y: auto;
    list-style: none;
  }

  li {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    padding: 7px 10px;
    border-radius: var(--radius-row);
    color: var(--color-muted);
    font-size: var(--text-body);
    cursor: default;
  }

  li.highlighted {
    background: var(--color-fill-hover);
    color: var(--color-text);
  }

  .row-label {
    flex: none;
    max-width: 60%;
    overflow: hidden;
    color: var(--color-text);
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .row-detail {
    min-width: 0;
    overflow: hidden;
    color: var(--color-faint);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .quick-empty {
    color: var(--color-faint);
  }
</style>
