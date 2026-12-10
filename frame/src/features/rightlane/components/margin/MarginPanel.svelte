<script lang="ts">
  import type { EngineChoice, Play, QuoteAnchor } from "$domain/rightlane";
  import Icon from "$shared/ui/Icon";
  import IconButton from "$shared/ui/IconButton";
  import { Cancel01Icon, Comment01Icon } from "@hugeicons/core-free-icons";
  import { tick } from "svelte";
  import { useRightLane } from "../../lib/context";
  import LaneChip from "../common/LaneChip.svelte";
  import EchoStrip from "../echo/EchoStrip.svelte";
  import Composer from "./Composer.svelte";
  import MarginCardView from "./MarginCard.svelte";

  let {
    quote = $bindable(null),
    focus = null,
    focusKey = 0,
    onclose,
  }: {
    /** The passage picked on the page, waiting for a note or a question. */
    quote?: QuoteAnchor | null;
    /** A card to bring into view, for "See that answer" and Echo. */
    focus?: string | null;
    focusKey?: number;
    onclose: () => void;
  } = $props();

  const { store, page, shell } = useRightLane();
  let list: HTMLElement | undefined = $state();
  let lit: string | null = $state(null);

  const source = $derived(page.source());
  const cards = $derived(source ? store.cardsFor(source.url) : []);
  const lane = $derived(store.currentLane);

  $effect(() => {
    if (focus) void show(focus);
  });

  async function show(cardId: string) {
    const card = store.data.cards.find((item) => item.id === cardId);
    if (!card) return;
    if (source?.url !== card.source.url) {
      shell.openCard(cardId);
      return;
    }
    lit = cardId;
    await tick();
    list
      ?.querySelector(`[data-card="${CSS.escape(cardId)}"]`)
      ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    if (card.quote) page.reveal(card.quote);
    setTimeout(() => {
      if (lit === cardId) lit = null;
    }, 2400);
  }

  async function scrollToEnd() {
    await tick();
    list?.scrollTo({ top: list.scrollHeight, behavior: "smooth" });
  }

  function note(text: string) {
    if (!source) return;
    store.comment(source, quote, text);
    quote = null;
    void scrollToEnd();
  }

  function ask(text: string, engine: EngineChoice, wholePage: boolean) {
    if (!source) return;
    store.ask(source, quote, text, engine, wholePage ? { page: page.text() } : {});
    quote = null;
    void scrollToEnd();
  }

  function play(chosen: Play, engine: EngineChoice) {
    if (!source) return;
    store.ask(source, quote, "", engine, { play: chosen, page: page.text() });
    quote = null;
    void scrollToEnd();
  }
</script>

<aside class="margin" aria-label="Margin">
  <header>
    <div class="titles">
      <h2><Icon icon={Comment01Icon} size={15} /> Margin</h2>
      {#if source}
        <p class="page" title={source.url}>
          {#if lane}<LaneChip {lane} />{/if}
          <span class="name">{source.title}</span>
        </p>
      {/if}
    </div>
    <IconButton
      icon={Cancel01Icon}
      size={14}
      buttonSize={26}
      label="Close Margin"
      onclick={onclose}
    />
  </header>

  {#if !source}
    <div class="empty">
      <p><strong>Margin works on pages and documents.</strong></p>
      <p>Open a page from the sidebar, select a sentence, then write a note or ask about it.</p>
    </div>
  {:else}
    <div class="scroll" bind:this={list}>
      <EchoStrip
        context={{
          url: source.url,
          title: source.title,
          text: page.text().slice(0, 1600),
          lane: store.lane,
        }}
        hideSamePageNotes
        louder={store.roughDay}
      />
      {#if cards.length === 0}
        <div class="hint">
          <p>Select a sentence on the page. It appears below, ready for a note or a question.</p>
          <p>
            Notes are yours and stay on this Mac. Questions go to Claude or ChatGPT on your own
            plan, with only what you see in <em>What was sent</em>.
          </p>
        </div>
      {/if}
      {#each cards as card (card.id)}
        <MarginCardView {card} highlighted={lit === card.id} onearlier={(id) => show(id)} />
      {/each}
    </div>

    <div class="compose">
      <Composer
        bind:quote
        {focusKey}
        placeholder={quote
          ? "Note on this passage, or ask about it"
          : "Note on this page, or ask about it"}
        onnote={note}
        onask={ask}
        onplay={play}
        onearlier={(id) => show(id)}
      />
    </div>
  {/if}
</aside>

<style>
  .margin {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
  }

  header {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 12px 10px 8px 14px;
  }

  .titles {
    flex: 1;
    min-width: 0;
  }

  h2 {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    font-size: var(--text-page-title);
    font-weight: 600;
  }

  .page {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 4px 0 0;
    color: var(--color-muted);
    font-size: var(--text-caption);
  }

  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .scroll {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 10px;
    min-height: 0;
    padding: 4px 10px 10px;
    overflow-y: auto;
  }

  .hint,
  .empty {
    padding: 4px 6px;
    color: var(--color-label-secondary);
    font-size: var(--text-label);
    line-height: 1.5;
  }

  .hint p,
  .empty p {
    margin: 0 0 8px;
  }

  .empty {
    padding: 16px;
  }

  .compose {
    padding: 0 10px 10px;
  }
</style>
