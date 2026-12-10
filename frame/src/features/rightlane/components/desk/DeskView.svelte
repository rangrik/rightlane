<script lang="ts">
  import type { BankNote, Play, SourceRef } from "$domain/rightlane";
  import Icon from "$shared/ui/Icon";
  import {
    Idea01Icon,
    PencilEdit02Icon,
    QuoteDownIcon,
    UserIcon,
  } from "@hugeicons/core-free-icons";
  import { tick } from "svelte";
  import { useRightLane } from "../../lib/context";
  import { DESK_TOOLS, REVIEWERS, reviewPlay } from "../../lib/desk";
  import EchoStrip from "../echo/EchoStrip.svelte";
  import EnginePicker from "../margin/EnginePicker.svelte";
  import MarginCardView from "../margin/MarginCard.svelte";

  let { focus = null }: { focus?: string | null } = $props();

  const { store } = useRightLane();
  const id = $props.id();

  const drafts = $derived(
    store.data.notes
      .filter((note) => note.folder === "lanes" || note.folder === "inbox")
      .sort((a, b) => b.at - a.at),
  );
  let chosen: string | null = $state(null);
  const note = $derived(
    store.data.notes.find((item) => item.id === (chosen ?? focus)) ?? drafts[0] ?? null,
  );
  let text = $state("");
  let loaded: string | null = null;
  let dump = $state(false);
  let help: HTMLElement | undefined = $state();
  let saveTimer: ReturnType<typeof setTimeout> | undefined;

  $effect(() => {
    if (focus) chosen = focus;
  });

  // Load the note's text when the note changes, not on every keystroke.
  $effect(() => {
    if (note && note.id !== loaded) {
      loaded = note.id;
      text = note.body;
    }
  });

  const source = $derived<SourceRef | null>(
    note ? { url: `bank:${note.id}`, title: note.title, host: "Bank" } : null,
  );
  const cards = $derived(source ? store.cardsFor(source.url) : []);
  // Echo listens to the paragraph being written, not the whole draft.
  const paragraph = $derived(
    text
      .trim()
      .split(/\n\s*\n/u)
      .at(-1) ?? "",
  );

  function input() {
    clearTimeout(saveTimer);
    const current = note;
    if (!current) return;
    saveTimer = setTimeout(() => {
      const title = /^#\s+(.+)$/mu.exec(text)?.[1]?.trim() ?? current.title;
      const saved: BankNote = { ...$state.snapshot(current), title, body: text, at: store.now() };
      store.saveNote(saved);
    }, 600);
  }

  async function run(play: Play) {
    if (!source) return;
    store.ask(source, null, "", store.engine, { play, page: text });
    await tick();
    help?.scrollTo({ top: help.scrollHeight, behavior: "smooth" });
  }

  const words = $derived(text.trim() ? text.trim().split(/\s+/u).length : 0);
</script>

<div class="desk" class:dump>
  <section class="paper">
    <header>
      <label class="sr-only" for="{id}-pick">Draft</label>
      <select
        id="{id}-pick"
        value={note?.id}
        onchange={(event) => (chosen = event.currentTarget.value)}
      >
        {#each drafts as item (item.id)}
          <option value={item.id}>{item.title}</option>
        {/each}
      </select>
      <span class="count">{words} words</span>
      <button
        type="button"
        class="dump-toggle"
        aria-pressed={dump}
        title="Hide everything but the page, and just write"
        onclick={() => (dump = !dump)}
      >
        <Icon icon={PencilEdit02Icon} size={14} />
        {dump ? "Done dumping" : "Dump"}
      </button>
    </header>
    {#if dump}
      <p class="dump-note">
        Dump mode: write it all out, badly. No help, no suggestions, no judgment until you press
        Done.
      </p>
    {/if}
    <label class="sr-only" for="{id}-text">Draft text</label>
    <textarea
      id="{id}-text"
      bind:value={text}
      oninput={input}
      spellcheck={!dump}
      placeholder="Start anywhere. Shape it later."></textarea>
  </section>

  {#if !dump}
    <aside class="help" bind:this={help} aria-label="Desk help">
      {#if source}
        <EchoStrip
          context={{
            url: source.url,
            title: note?.title ?? "",
            text: paragraph,
            lane: note?.lane ?? store.lane,
          }}
          louder={store.roughDay}
        />
      {/if}
      <div class="tools">
        <div class="engine"><EnginePicker /></div>
        <h3><Icon icon={QuoteDownIcon} size={13} /> Write</h3>
        {#each DESK_TOOLS.filter((tool) => tool.group === "write") as tool (tool.id)}
          <button type="button" class="tool" onclick={() => run(tool)}
            ><strong>{tool.name}</strong><span>{tool.about}</span></button
          >
        {/each}
        <h3><Icon icon={UserIcon} size={13} /> Check as</h3>
        {#each REVIEWERS as reviewer (reviewer.id)}
          <button type="button" class="tool" onclick={() => run(reviewPlay(reviewer))}
            ><strong>{reviewer.name}</strong><span>{reviewer.about}</span></button
          >
        {/each}
        <h3><Icon icon={Idea01Icon} size={13} /> Think</h3>
        {#each DESK_TOOLS.filter((tool) => tool.group === "think") as tool (tool.id)}
          <button type="button" class="tool" onclick={() => run(tool)}
            ><strong>{tool.name}</strong><span>{tool.about}</span></button
          >
        {/each}
      </div>
      {#each cards as card (card.id)}
        <MarginCardView {card} wholeLabel="On this draft" />
      {/each}
    </aside>
  {/if}
</div>

<style>
  .desk {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 320px;
    height: 100%;
    min-height: 0;
  }

  .desk.dump {
    grid-template-columns: minmax(0, 1fr);
  }

  .paper {
    display: flex;
    flex-direction: column;
    min-height: 0;
    padding: 18px 28px 0;
  }

  header {
    display: flex;
    align-items: center;
    gap: 10px;
    max-width: 680px;
    width: 100%;
    margin: 0 auto 8px;
  }

  select {
    max-width: 320px;
    height: 28px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--radius-control-compact);
    background: var(--color-control);
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-label);
  }

  .count {
    flex: 1;
    color: var(--color-faint);
    font-size: var(--text-caption);
  }

  .dump-toggle {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 28px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--radius-control-compact);
    background: var(--color-control);
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-label);
    cursor: pointer;
  }

  .dump-toggle[aria-pressed="true"] {
    background: var(--color-lit);
    color: var(--color-on-lit);
  }

  .dump-note {
    max-width: 680px;
    width: 100%;
    margin: 0 auto 8px;
    color: var(--color-muted);
    font-size: var(--text-label);
  }

  textarea {
    flex: 1;
    width: 100%;
    max-width: 680px;
    margin: 0 auto;
    padding: 12px 0 40px;
    border: 0;
    outline: 0;
    background: none;
    color: var(--color-text);
    font-family: var(--font-sans);
    font-size: 16px;
    line-height: 1.7;
    resize: none;
  }

  .help {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-height: 0;
    padding: 14px 12px 20px;
    overflow-y: auto;
    border-inline-start: 1px solid var(--color-border);
  }

  .tools {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .engine {
    margin-block-end: 4px;
  }

  h3 {
    display: flex;
    align-items: center;
    gap: 5px;
    margin: 10px 4px 4px;
    color: var(--color-muted);
    font-size: var(--text-caption);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .tool {
    display: flex;
    align-items: baseline;
    gap: 8px;
    padding: 6px 8px;
    border: 0;
    border-radius: var(--radius-inset);
    background: none;
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-body);
    text-align: start;
    cursor: pointer;
  }

  .tool:hover {
    background: var(--row-hover);
  }

  .tool strong {
    flex: none;
    font-weight: 600;
  }

  .tool span {
    overflow: hidden;
    color: var(--color-muted);
    font-size: var(--text-label);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
