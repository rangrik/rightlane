<script lang="ts">
  import type { EngineChoice, Play, QuoteAnchor } from "$domain/rightlane";
  import { earlierAnswer } from "$domain/rightlane";
  import Icon from "$shared/ui/Icon";
  import IconButton from "$shared/ui/IconButton";
  import KeyHint from "$shared/ui/KeyHint";
  import { Cancel01Icon, SparklesIcon, TextSelectionIcon } from "@hugeicons/core-free-icons";
  import { useRightLane } from "../../lib/context";
  import { ago } from "../../lib/time";
  import EnginePicker from "./EnginePicker.svelte";

  let {
    quote = $bindable(null),
    placeholder = "Write a note, or ask a question",
    compact = false,
    onnote,
    onask,
    onplay,
    onearlier,
    showPlays = true,
    focusKey = 0,
  }: {
    quote?: QuoteAnchor | null;
    placeholder?: string;
    compact?: boolean;
    onnote: (text: string) => void;
    onask: (text: string, engine: EngineChoice, wholePage: boolean) => void;
    onplay?: (play: Play, engine: EngineChoice) => void;
    /** Shows the card that already holds an answer to nearly this question. */
    onearlier?: (cardId: string) => void;
    showPlays?: boolean;
    /** Changing it moves focus into the field. */
    focusKey?: number;
  } = $props();

  const { store, page } = useRightLane();
  const id = $props.id();
  let text = $state("");
  let wholePage = $state(false);
  let plays = $state(false);
  let field: HTMLTextAreaElement | undefined = $state();

  const earlier = $derived(text.trim().length > 12 ? earlierAnswer(store.data, text) : null);

  $effect(() => {
    if (focusKey) field?.focus();
  });

  // The field grows with what is typed, up to a few lines.
  $effect(() => {
    void text;
    if (!field) return;
    field.style.height = "auto";
    field.style.height = `${Math.min(field.scrollHeight, 160)}px`;
  });

  function send(ask: boolean) {
    const words = text.trim();
    if (!words) return;
    if (ask) onask(words, store.engine, wholePage);
    else onnote(words);
    text = "";
    wholePage = false;
  }

  function keydown(event: KeyboardEvent) {
    if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    send(event.metaKey || event.ctrlKey);
  }

  function useSelection() {
    const picked = page.selection();
    if (picked) quote = picked;
    field?.focus();
  }
</script>

<div class="composer" class:compact>
  {#if quote}
    <div class="quote">
      <span class="mark" aria-hidden="true"></span>
      <span class="words">{quote.exact}</span>
      <IconButton
        icon={Cancel01Icon}
        size={12}
        buttonSize={20}
        label="Comment on the whole page instead"
        onclick={() => (quote = null)}
      />
    </div>
  {/if}

  {#if earlier}
    <div class="earlier" role="status">
      <span>You asked this {ago(earlier.at, store.now())}.</span>
      {#if onearlier}
        <button type="button" onclick={() => onearlier(earlier.card)}>See that answer</button>
      {/if}
    </div>
  {/if}

  <label class="sr-only" for="{id}-field">{placeholder}</label>
  <textarea
    id="{id}-field"
    bind:this={field}
    bind:value={text}
    rows="1"
    {placeholder}
    onkeydown={keydown}></textarea>

  <div class="row">
    {#if !compact}
      <IconButton
        icon={TextSelectionIcon}
        size={15}
        buttonSize={26}
        label="Quote the selected text"
        onclick={useSelection}
      />
    {/if}
    {#if showPlays && onplay}
      <IconButton
        icon={SparklesIcon}
        size={15}
        buttonSize={26}
        label="Plays: saved questions"
        active={plays}
        expanded={plays}
        onclick={() => (plays = !plays)}
      />
    {/if}
    <EnginePicker />
    <span class="grow"></span>
    {#if !compact}
      <label class="page-toggle" title="Also send the whole document, not just the quote">
        <input type="checkbox" bind:checked={wholePage} /> Whole page
      </label>
    {/if}
  </div>

  {#if plays && onplay}
    <div class="plays" role="group" aria-label="Plays">
      {#each store.data.plays as play (play.id)}
        <button
          type="button"
          class="play"
          onclick={() => {
            onplay(play, store.engine);
            plays = false;
          }}><Icon icon={SparklesIcon} size={12} />{play.name}</button
        >
      {/each}
    </div>
  {/if}

  <div class="hints" aria-hidden="true">
    <span><KeyHint keys={["↩"]} /> note to self</span>
    <span><KeyHint keys={["⌘", "↩"]} /> ask</span>
  </div>
</div>

<style>
  .composer {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px;
    border-radius: var(--radius-card);
    background: var(--color-field);
    box-shadow: var(--shadow-field);
  }

  .composer:focus-within {
    box-shadow: var(--shadow-field-focus);
  }

  .compact {
    padding: 8px;
    border-radius: var(--radius-row);
  }

  .quote {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 6px 4px 6px 8px;
    border-radius: var(--radius-inset);
    background: var(--color-soft-lemon-wash);
    font-size: var(--text-label);
  }

  .mark {
    flex: none;
    align-self: stretch;
    width: 2px;
    border-radius: 2px;
    background: var(--color-soft-lemon);
  }

  .words {
    display: -webkit-box;
    flex: 1;
    overflow: hidden;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    -webkit-box-orient: vertical;
    color: var(--color-label-secondary);
  }

  .earlier {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    padding: 6px 8px;
    border-radius: var(--radius-inset);
    background: var(--color-soft-sky-wash);
    color: var(--color-soft-sky-ink);
    font-size: var(--text-label);
  }

  .earlier button {
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-text);
    font: inherit;
    font-weight: 600;
    text-decoration: underline;
    cursor: pointer;
  }

  textarea {
    box-sizing: border-box;
    width: 100%;
    min-height: 36px;
    padding: 2px 4px;
    border: 0;
    background: none;
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-body);
    line-height: 1.45;
    resize: none;
    outline: none;
  }

  textarea::placeholder {
    color: var(--color-faint);
  }

  .row {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .grow {
    flex: 1;
  }

  .page-toggle {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--color-muted);
    font-size: var(--text-caption);
    white-space: nowrap;
    cursor: pointer;
  }

  .page-toggle input {
    margin: 0;
    accent-color: var(--color-lit);
  }

  .plays {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .play {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-height: 26px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--radius-capsule);
    background: var(--color-control);
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-label);
    cursor: pointer;
  }

  .play:hover {
    background: var(--color-control-hover);
  }

  .hints {
    display: flex;
    gap: 12px;
    color: var(--color-faint);
    font-size: var(--text-caption);
  }

  .hints span {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  .compact .hints {
    display: none;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
