<script lang="ts">
  // Right Lane: kept sites as a grid at the top of the column, under the
  // address field, as Arc lays out its favourites. Owned by Right Lane, not
  // upstream (see rightlane/README.md).
  import * as m from "$shared/i18n/messages";
  import { EssentialTile } from "$features/essentials";
  import { TabList, type sidebarTree } from "$features/tabs";
  import * as tabDrag from "$session/tab-drag.svelte";

  let {
    entries,
    splitting,
    onSelect,
  }: {
    entries: ReturnType<typeof sidebarTree>["favorites"];
    splitting: boolean;
    onSelect: (id: string) => void;
  } = $props();

  /** The narrowest a tile may get before a row gives one up, and the gap. */
  const TILE_FLOOR = 48;
  const TILE_GAP = 6;
  let width = $state(0);
  const fit = $derived(Math.max(1, Math.floor((width + TILE_GAP) / (TILE_FLOOR + TILE_GAP))));
  // Fewer sites than a row holds share the row between them.
  const columns = $derived(Math.max(1, Math.min(entries.length, fit)));
</script>

<div class="rl-essentials" data-cascade style:--cascade={0}>
  <div
    class="dock-sites rl-essentials-grid"
    bind:clientWidth={width}
    data-essentials-drop
    data-over={tabDrag.overEssentials()}
    data-empty={entries.length === 0}
  >
    {#if entries.length === 0}<span class="dock-sites-hint">{m.essential_drop_hint()}</span>{/if}
    <TabList
      {entries}
      section="favorites"
      variant="essentials"
      {columns}
      label={m.essentials()}
      {splitting}
      {onSelect}>{#snippet essentialTile(props)}<EssentialTile {...props} />{/snippet}</TabList
    >
  </div>
  {#if tabDrag.moveFailed()}<p class="sidebar-move-error" role="alert">
      {m.essential_move_failed()}
    </p>{/if}
</div>

<style>
  .rl-essentials {
    flex: none;
    padding: 2px var(--sidebar-inset) 10px;
  }

  /* Three rows show at once; more scroll inside the grid. */
  .rl-essentials-grid {
    max-height: calc(var(--dock-tile) * 3 + var(--dock-gap) * 2);
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-width: none;
  }

  .rl-essentials-grid::-webkit-scrollbar {
    display: none;
  }

  /* Upstream's stack grows upwards from the dock; at the top it reads down. */
  .rl-essentials-grid :global(.dock-stack) {
    flex-wrap: wrap;
  }
</style>
