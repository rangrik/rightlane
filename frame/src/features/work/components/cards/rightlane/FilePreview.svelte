<script lang="ts">
  /**
   * Right Lane: what an imported file holds, on its card: a PDF's first page,
   * or a text file's first lines (Markdown read as a page reads it). Anything
   * else, and any file that cannot be read, keeps the card's own body.
   */
  import type { Snippet } from "svelte";
  import type { CanvasItem } from "../../../lib/canvas-model";
  import {
    isMarkdown,
    mediaPreview,
    textLines,
    type RightlaneMediaPreview,
  } from "../../../lib/rightlane-previews";
  let { item, resource, children }: { item: CanvasItem; resource: string; children?: Snippet } =
    $props();

  const asset = $derived(item.media?.asset);
  let preview = $state<RightlaneMediaPreview | null>(null);
  let failed = $state(false);

  $effect(() => {
    const media = item.media;
    preview = null;
    failed = false;
    if (!media || !resource || media.asset.kind === "image") return;
    let gone = false;
    void mediaPreview(media.profile, resource, media.asset.digest).then((next) => {
      if (!gone) preview = next;
    });
    return () => {
      gone = true;
    };
  });

  /** The file's type in a word, for the plate a file without a preview stands on. */
  const badge = $derived(
    asset?.kind === "pdf"
      ? "PDF"
      : (/\.([a-z0-9]{1,5})$/iu.exec(asset?.name ?? item.title)?.[1]?.toUpperCase() ?? ""),
  );
  const markdown = $derived(isMarkdown(asset?.name ?? item.title));
  const lines = $derived(preview?.kind === "text" ? textLines(preview.text, markdown) : []);
</script>

{#if preview?.kind === "picture" && !failed}
  <div class="sheet">
    <img
      src={preview.src}
      alt=""
      decoding="async"
      draggable="false"
      onerror={() => (failed = true)}
    />
  </div>
{:else if preview?.kind === "text" && lines.length}
  <div class="sheet" aria-hidden="true">
    <div class="lines" class:plain={!markdown}>
      {#each lines as line, index (index)}
        {#if line.kind === "blank"}<span class="gap"></span>
        {:else}<span class="line k-{line.kind}">{line.text}</span>{/if}
      {/each}
    </div>
  </div>
{:else if badge && resource}
  <div class="sheet plate" aria-hidden="true"><span class="badge">{badge}</span></div>
{:else}
  {@render children?.()}
{/if}

<style>
  /* The file as a sheet on the card: its top, clipped, never scrolled. */
  .sheet {
    position: relative;
    block-size: 100%;
    min-block-size: 0;
    margin-block-end: 6px;
    border-radius: var(--radius-row);
    background: var(--color-fill);
    overflow: hidden;
  }

  /* The edge is drawn over the page, so a white page keeps it on a white card. */
  .sheet::after {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    box-shadow: inset 0 0 0 1px var(--color-border);
    pointer-events: none;
    content: "";
  }

  .sheet img {
    display: block;
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
    object-position: top center;
    mask-image: linear-gradient(to bottom, black calc(100% - 16px), transparent);
  }

  /* The last lines fade out, so a cut reads as "more below". */
  .lines {
    display: flex;
    flex-direction: column;
    gap: 1px;
    block-size: 100%;
    box-sizing: border-box;
    padding: 10px 12px;
    color: var(--color-muted);
    font-size: 10.5px;
    line-height: 14px;
    user-select: none;
    pointer-events: none;
    mask-image: linear-gradient(to bottom, black calc(100% - 28px), transparent);
  }

  .line {
    flex: none;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .k-heading {
    color: var(--color-text);
    font-weight: 600;
    font-size: 12px;
    line-height: 16px;
  }

  .k-item::before {
    content: "•  ";
    color: var(--color-faint);
  }

  .k-quote {
    padding-inline-start: 6px;
    border-inline-start: 2px solid var(--color-border-strong);
    font-style: italic;
  }

  .k-code {
    font-family: var(--font-mono);
    font-size: 10px;
  }

  /* Plain text and code keep their own spacing, in the code face. */
  .plain .line {
    font-family: var(--font-mono);
    font-size: 10px;
    white-space: pre;
  }

  .gap {
    flex: none;
    block-size: 5px;
  }

  .plate {
    display: grid;
    place-items: center;
  }

  .badge {
    padding: 4px 8px;
    border-radius: var(--radius-inset);
    box-shadow: inset 0 0 0 1px var(--color-border-strong);
    color: var(--color-muted);
    font: 600 var(--text-label) var(--font-mono);
    letter-spacing: 0.04em;
  }
</style>
