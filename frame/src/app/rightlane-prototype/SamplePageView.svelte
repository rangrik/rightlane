<script lang="ts">
  import type { QuoteAnchor } from "$domain/rightlane";
  import Icon from "$shared/ui/Icon";
  import { PlayIcon } from "@hugeicons/core-free-icons";
  import { tick } from "svelte";
  import type { SamplePage } from "./fixtures/pages";
  import { pageTextOf, paint, rangeFor, selectionAnchor } from "./text-map";

  let {
    page,
    read = 0,
    quotes = [],
    onread,
    onselect,
  }: {
    page: SamplePage;
    /** How far the person had read, to land them back there. */
    read?: number;
    /** Quotes with notes on them, marked on the page. */
    quotes?: QuoteAnchor[];
    onread?: (share: number) => void;
    /** Text was selected: a quote is ready for Margin or Catch. */
    onselect?: (quote: QuoteAnchor | null) => void;
  } = $props();

  let scroller: HTMLElement | undefined = $state();
  let body: HTMLElement | undefined = $state();
  let flashTimer: ReturnType<typeof setTimeout> | undefined;

  // Land where the person stopped reading.
  $effect(() => {
    void page.source.url;
    void tick().then(() => {
      if (!scroller) return;
      scroller.scrollTop = read * Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    });
  });

  $effect(() => {
    if (!body) return;
    const ranges = quotes.map((quote) => rangeFor(body!, quote)).filter((range) => range !== null);
    paint("rl-notes", ranges);
    return () => paint("rl-notes", []);
  });

  function scrolled() {
    if (!scroller) return;
    const room = scroller.scrollHeight - scroller.clientHeight;
    onread?.(room > 0 ? scroller.scrollTop / room : 1);
  }

  function mouseup() {
    if (!body) return;
    onselect?.(selectionAnchor(body));
  }

  export function selection(): QuoteAnchor | null {
    return body ? selectionAnchor(body) : null;
  }

  export function text(): string {
    return body ? pageTextOf(body) : "";
  }

  export function reveal(quote: QuoteAnchor): boolean {
    if (!body) return false;
    const range = rangeFor(body, quote);
    if (!range) return false;
    paint("rl-flash", [range]);
    const box = range.getBoundingClientRect();
    const frame = scroller?.getBoundingClientRect();
    if (scroller && frame) {
      scroller.scrollBy({ top: box.top - frame.top - frame.height / 3, behavior: "smooth" });
    }
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => paint("rl-flash", []), 1800);
    return true;
  }
</script>

<div class="scroller" bind:this={scroller} onscroll={scrolled}>
  <div class="address" data-no-quote>
    <span class="lock" aria-hidden="true"></span>
    <span class="host">{page.source.host}</span>
    <span class="path">{page.source.url.replace(/^https?:\/\/[^/]+/u, "")}</span>
  </div>

  <!-- Selection is read on mouse up; the keyboard path is ⌥M, which reads it directly. -->
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <article class="page" data-kind={page.kind} bind:this={body} onmouseup={mouseup}>
    {#if page.byline}<p class="byline" data-no-quote>{page.byline}</p>{/if}
    {#each page.blocks as block, index (index)}
      {#if block.t === "h1"}
        <h1>{block.text}</h1>
      {:else if block.t === "h2"}
        <h2>{block.text}</h2>
      {:else if block.t === "p"}
        <p>{block.text}</p>
      {:else if block.t === "li"}
        <ul><li>{block.text}</li></ul>
      {:else if block.t === "pull"}
        <blockquote>{block.text}</blockquote>
      {:else if block.t === "comment"}
        <div class="comment">
          <div class="who" data-no-quote>
            <strong>{block.who}</strong> <span>{block.when}</span>
          </div>
          <p>{block.text}</p>
        </div>
      {:else if block.t === "video"}
        <div class="video" data-no-quote>
          <span class="play"><Icon icon={PlayIcon} size={28} /></span>
          <span class="caption">{block.text}</span>
        </div>
      {/if}
    {/each}
  </article>
</div>

<style>
  .scroller {
    height: 100%;
    overflow-y: auto;
  }

  .address {
    position: sticky;
    top: 0;
    z-index: 1;
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 8px 16px;
    background: color-mix(in srgb, var(--color-page) 88%, transparent);
    backdrop-filter: blur(12px);
    color: var(--color-muted);
    font-size: var(--text-caption);
  }

  .lock {
    width: 6px;
    height: 6px;
    margin-inline-end: 6px;
    border-radius: 50%;
    background: var(--color-success);
  }

  .host {
    color: var(--color-label-secondary);
    font-weight: 600;
  }

  .path {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .page {
    max-width: 660px;
    margin: 0 auto;
    padding: 20px 32px 120px;
    font-size: 16px;
    line-height: 1.7;
  }

  .page[data-kind="doc"],
  .page[data-kind="issue"] {
    font-size: 15px;
    line-height: 1.6;
  }

  .byline {
    margin: 0 0 12px;
    color: var(--color-muted);
    font-size: var(--text-label);
  }

  h1 {
    margin: 0 0 18px;
    font-size: 28px;
    font-weight: 700;
    line-height: 1.25;
    letter-spacing: -0.01em;
  }

  h2 {
    margin: 32px 0 8px;
    font-size: 19px;
    font-weight: 650;
    line-height: 1.35;
  }

  p {
    margin: 0 0 16px;
  }

  ul {
    margin: 0 0 8px;
    padding-inline-start: 22px;
  }

  blockquote {
    margin: 24px 0;
    padding: 4px 0 4px 18px;
    border-inline-start: 3px solid var(--color-soft-lemon);
    font-size: 19px;
    font-weight: 550;
    line-height: 1.5;
  }

  .comment {
    margin: 0 0 12px;
    padding: 12px 14px;
    border-radius: var(--radius-row);
    background: var(--color-fill);
  }

  .comment p {
    margin: 4px 0 0;
  }

  .who {
    font-size: var(--text-label);
  }

  .who span {
    color: var(--color-muted);
  }

  .video {
    position: relative;
    display: grid;
    place-items: center;
    aspect-ratio: 16 / 9;
    margin: 0 0 20px;
    border-radius: var(--radius-card);
    background:
      radial-gradient(circle at 30% 30%, var(--color-soft-lilac), transparent 55%),
      radial-gradient(circle at 75% 70%, var(--color-soft-peach), transparent 50%),
      var(--color-term);
  }

  .play {
    display: grid;
    place-items: center;
    width: 64px;
    height: 64px;
    border-radius: 50%;
    background: color-mix(in srgb, var(--color-canvas) 70%, transparent);
    color: var(--color-text);
  }

  .caption {
    position: absolute;
    bottom: 12px;
    left: 16px;
    color: var(--color-text);
    font-size: var(--text-label);
    font-weight: 600;
  }

  :global(::highlight(rl-notes)) {
    background-color: var(--color-soft-lemon-wash);
    text-decoration: underline 2px var(--color-soft-lemon);
    text-underline-offset: 4px;
  }

  :global(::highlight(rl-flash)) {
    background-color: var(--color-soft-lemon);
  }
</style>
