<script lang="ts">
  // Right Lane: the spaces as a row of marks at the foot of the column, as
  // Arc lays them out. Owned by Right Lane, not upstream (see rightlane/README.md).
  import "./space-hue.css";
  import * as m from "$shared/i18n/messages";
  import { Add01Icon } from "@hugeicons/core-free-icons";
  import { tabs } from "$domain/tabs";
  import Icon from "$shared/ui/Icon";
  import { reducedMotion } from "$shared/lib/motion";
  import SpaceGlyph from "./SpaceGlyph.svelte";
  import { spaceKeys } from "../lib/space-keys";
  import * as requests from "../lib/space-requests.svelte";

  const spaces = $derived(tabs.spaces());
  const activeId = $derived(tabs.activeSpaceId());
  // One stop in the tab order; the arrows move along the row.
  let focusId = $state<string | null>(null);
  const stop = $derived(
    spaces.some((space) => space.id === focusId) ? focusId : (activeId ?? spaces[0]?.id ?? null),
  );
  let strip = $state<HTMLElement>();

  // The current space stays in view when the row is longer than the column.
  $effect(() => {
    const id = activeId;
    if (!strip || !id) return;
    strip.querySelector<HTMLElement>(`[data-space-id="${CSS.escape(id)}"]`)?.scrollIntoView({
      block: "nearest",
      inline: "nearest",
      behavior: reducedMotion() ? "instant" : "smooth",
    });
  });

  function choose(id: string) {
    if (id !== activeId) void tabs.switchSpace(id);
  }

  // The editor opens from the title, so only the current space offers it.
  function context(event: MouseEvent, id: string) {
    event.preventDefault();
    if (id === activeId) requests.ask("edit");
  }

  // Clipped spaces fade at the edges, so a longer row reads as one.
  let overflowing = $state(false);
  $effect(() => {
    const row = strip;
    if (!row) return;
    const measure = () => (overflowing = row.scrollWidth > row.clientWidth + 1);
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    measure();
    return () => observer.disconnect();
  });
  $effect(() => {
    void spaces.length;
    if (strip) overflowing = strip.scrollWidth > strip.clientWidth + 1;
  });

  function move(event: KeyboardEvent) {
    const at = spaces.findIndex((space) => space.id === stop);
    if (at === -1) return;
    const next =
      event.key === "ArrowRight"
        ? Math.min(spaces.length - 1, at + 1)
        : event.key === "ArrowLeft"
          ? Math.max(0, at - 1)
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? spaces.length - 1
              : -1;
    if (next === -1) return;
    event.preventDefault();
    focusId = spaces[next]!.id;
    strip?.querySelector<HTMLElement>(`[data-space-id="${CSS.escape(focusId)}"]`)?.focus();
  }
</script>

<div class="rl-space-foot">
  <div
    bind:this={strip}
    class="rl-space-strip"
    role="toolbar"
    tabindex="-1"
    aria-label={m.space_switcher()}
    data-overflow={overflowing || undefined}
    onkeydown={move}
  >
    {#each spaces as space, index (space.id)}
      {@const keys = spaceKeys(index)}
      <button
        type="button"
        class="rl-space"
        data-space-id={space.id}
        tabindex={space.id === stop ? 0 : -1}
        title={keys ? `${space.name}  ${keys}` : space.name}
        aria-label={space.name}
        aria-current={space.id === activeId || undefined}
        aria-keyshortcuts={keys ?? undefined}
        onfocus={() => (focusId = space.id)}
        onclick={() => choose(space.id)}
        oncontextmenu={(event) => context(event, space.id)}
      >
        {#if space.icon}<SpaceGlyph icon={space.icon} color={space.color} size={16} />{:else}<span
            class="rl-space-initial"
            data-space-hue={space.color}
            aria-hidden="true">{[...space.name][0] ?? ""}</span
          >{/if}
      </button>
    {/each}
  </div>
  <button
    type="button"
    class="rl-space-new"
    title={m.space_new()}
    aria-label={m.space_new()}
    onclick={() => requests.ask("new")}><Icon icon={Add01Icon} size={16} /></button
  >
</div>

<style>
  .rl-space-foot {
    display: flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
    height: var(--dock-tile);
  }

  .rl-space-strip {
    display: flex;
    flex: 1;
    align-items: center;
    justify-content: center;
    gap: 4px;
    min-width: 0;
    overflow-x: auto;
    overscroll-behavior: contain;
    scrollbar-width: none;
    outline: none;
  }

  .rl-space-strip[data-overflow] {
    mask-image: linear-gradient(
      to right,
      transparent 0,
      black 16px,
      black calc(100% - 16px),
      transparent 100%
    );
  }

  .rl-space-strip::-webkit-scrollbar {
    display: none;
  }

  /* Centred while they fit; once they overflow, the row starts at its first. */
  .rl-space-strip > :first-child {
    margin-inline-start: auto;
  }

  .rl-space-strip > :last-child {
    margin-inline-end: auto;
  }

  .rl-space,
  .rl-space-new {
    display: grid;
    flex: none;
    width: 28px;
    height: 28px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-row);
    background: transparent;
    color: var(--color-muted);
    cursor: default;
    outline: none;
    place-items: center;
    transition:
      background-color var(--motion-fast) var(--ease-out),
      opacity var(--motion-fast) var(--ease-out);
  }

  .rl-space {
    opacity: 0.7;
    filter: saturate(0.6);
  }

  .rl-space[aria-current="true"] {
    background: var(--row-hover);
    color: var(--color-text);
    opacity: 1;
    filter: none;
  }

  .rl-space-new {
    border-radius: 50%;
  }

  .rl-space:hover,
  .rl-space:focus-visible,
  .rl-space-new:hover,
  .rl-space-new:focus-visible {
    background: var(--row-hover);
    color: var(--color-text);
    opacity: 1;
  }

  .rl-space:focus-visible,
  .rl-space-new:focus-visible {
    box-shadow: var(--row-rim);
  }

  .rl-space-initial {
    display: grid;
    inline-size: 16px;
    block-size: 16px;
    color: var(--space-ink);
    font-size: 13px;
    font-weight: 600;
    line-height: 16px;
    text-transform: uppercase;
    place-items: center;
  }

  /* With the switcher down here, the space's name up top is a title, as in
     Arc: it still opens the full list, but no longer points down to it. */
  :global(.space-chip .space-chevron) {
    display: none;
  }

  @media (prefers-reduced-motion: reduce) {
    .rl-space,
    .rl-space-new {
      transition: none;
    }
  }
</style>
