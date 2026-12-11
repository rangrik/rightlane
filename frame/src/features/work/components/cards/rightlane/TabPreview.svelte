<script lang="ts">
  /**
   * Right Lane: the page a tab card stands for, as the browser last drew it.
   * Until a capture arrives (or where none can be taken) the site's mark
   * stands on a quiet plate, so the card never reads as an empty box.
   */
  import { untrack } from "svelte";
  import HostGlyph from "../HostGlyph.svelte";
  import { displayHost } from "$shared/ui/data/Artifact";
  import type { CanvasItem } from "../../../lib/canvas-model";
  import {
    heldTabPreview,
    tabPreview,
    TAB_REFRESH_MS,
    TAB_RETRY_MS,
  } from "../../../lib/rightlane-previews";
  let { item, tab }: { item: CanvasItem; tab: string } = $props();

  let src = $state<string | null>(untrack(() => heldTabPreview(tab)));
  let failed = $state<string | null>(null);
  const host = $derived(displayHost(item.detail) || item.detail);

  $effect(() => {
    // Asked again whenever the tab is another page: its title or its site.
    const id = tab;
    void item.title;
    void item.detail;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let gone = false;
    let attempt = 0;
    const ask = async () => {
      if (gone) return;
      const next =
        document.visibilityState === "hidden" ? heldTabPreview(id) : await tabPreview(id);
      if (gone) return;
      if (next) src = next;
      const retry = !next && attempt < TAB_RETRY_MS.length ? TAB_RETRY_MS[attempt++] : undefined;
      timer = setTimeout(ask, retry ?? TAB_REFRESH_MS);
    };
    void ask();
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  });
</script>

<div class="preview" class:held={!!src && failed !== src}>
  {#if src && failed !== src}
    <img {src} alt="" decoding="async" draggable="false" onerror={() => (failed = src)} />
  {:else}
    <span class="plate" aria-hidden="true">
      <HostGlyph url={item.detail} icon={item.icon ?? null} size={36} initial={false} />
      {#if host}<span class="host">{host}</span>{/if}
    </span>
  {/if}
</div>

<style>
  .preview {
    position: relative;
    display: grid;
    place-items: center;
    aspect-ratio: 16 / 9;
    overflow: hidden;
    background: linear-gradient(to bottom, var(--color-fill), transparent);
  }

  /* The page's top, as the person left it; never stretched. */
  img {
    display: block;
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
    object-position: top center;
  }

  /* A hairline where the page meets the card's header. */
  .preview.held::after {
    position: absolute;
    inset: auto 0 0;
    block-size: 1px;
    background: var(--color-border);
    content: "";
  }

  /* No picture yet: the site, set large on the plate, never an empty box. */
  .plate {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    max-inline-size: calc(100% - 32px);
  }

  .host {
    max-inline-size: 100%;
    overflow: hidden;
    color: var(--color-muted);
    font-size: var(--text-label);
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
