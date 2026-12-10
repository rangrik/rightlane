<script lang="ts">
  import Icon from "$shared/ui/Icon";
  import KeyHint from "$shared/ui/KeyHint";
  import {
    InboxIcon,
    LifebuoyIcon,
    ParkingAreaSquareIcon,
    Target02Icon,
    Timer02Icon,
  } from "@hugeicons/core-free-icons";
  import { useRightLane } from "../../lib/context";
  import LaneChip from "../common/LaneChip.svelte";

  let {
    onpark,
    oncatch,
    onroundend,
  }: {
    onpark: () => void;
    oncatch: () => void;
    /** The focus round ran out: time for a check-in. */
    onroundend: () => void;
  } = $props();

  const { store } = useRightLane();
  const id = $props.id();
  const lane = $derived(store.currentLane);
  let editing = $state(false);
  let draft = $state("");
  let now = $state(store.now());

  $effect(() => {
    if (!store.focus) return;
    now = store.now();
    const timer = setInterval(() => {
      now = store.now();
      const round = store.focus;
      if (round && now >= round.startedAt + round.minutes * 60_000) onroundend();
    }, 1000);
    return () => clearInterval(timer);
  });

  const left = $derived.by(() => {
    const round = store.focus;
    if (!round) return null;
    const ms = Math.max(0, round.startedAt + round.minutes * 60_000 - now);
    const minutes = Math.floor(ms / 60_000);
    const seconds = Math.floor((ms % 60_000) / 1000);
    return {
      label: `${minutes}:${seconds.toString().padStart(2, "0")}`,
      share: 1 - ms / (round.minutes * 60_000),
    };
  });

  function edit() {
    draft = lane?.next ?? "";
    editing = true;
  }

  function save() {
    if (lane && draft.trim() !== lane.next) store.setNext(lane.id, draft.trim());
    editing = false;
  }

  function keydown(event: KeyboardEvent) {
    if (event.key === "Enter") {
      event.preventDefault();
      save();
    } else if (event.key === "Escape") {
      event.stopPropagation();
      editing = false;
    }
  }
</script>

<div class="bar">
  <div class="now" class:rough={store.roughDay}>
    {#if lane}<LaneChip {lane} size="large" />{/if}
    <div class="next">
      <Icon icon={Target02Icon} size={15} />
      <span class="label">Now</span>
      {#if editing}
        <label class="sr-only" for="{id}-next">What you're doing now</label>
        <!-- svelte-ignore a11y_autofocus -->
        <input
          id="{id}-next"
          bind:value={draft}
          autofocus
          placeholder="One line: what you're doing now"
          onblur={save}
          onkeydown={keydown}
        />
      {:else}
        <button type="button" class="text" title="Change what you're doing now" onclick={edit}>
          {lane?.next || "Say what you're doing now"}
        </button>
      {/if}
    </div>

    {#if store.roughDay}
      <span class="badge"><Icon icon={LifebuoyIcon} size={13} /> Rough day</span>
    {/if}

    {#if left}
      <button type="button" class="timer" title="End this focus round" onclick={onroundend}>
        <span class="ring" style:--share={left.share}></span>
        {left.label}
      </button>
    {:else}
      <button type="button" class="action" onclick={() => store.startFocus(25)}>
        <Icon icon={Timer02Icon} size={14} /> <span class="word">Focus 25 min</span>
      </button>
    {/if}
    <button type="button" class="action" onclick={oncatch} title="Catch a thought">
      <Icon icon={InboxIcon} size={14} /> <span class="word">Catch</span>
      <KeyHint keys={["⌥", "Space"]} />
    </button>
    <button type="button" class="action" onclick={onpark} title="Park this lane">
      <Icon icon={ParkingAreaSquareIcon} size={14} /> <span class="word">Park</span>
      <KeyHint keys={["⌥", "P"]} />
    </button>
  </div>
</div>

<style>
  .bar {
    container: now / inline-size;
  }

  .now {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    min-height: 40px;
    padding: 4px 6px 4px 8px;
  }

  .rough {
    padding-inline: 8px;
    border-radius: var(--radius-row);
    background: var(--color-soft-mint-wash);
  }

  .next {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 6px;
    min-width: 0;
    color: var(--color-muted);
  }

  .label {
    flex: none;
    color: var(--color-muted);
    font-size: var(--text-label);
    font-weight: 600;
  }

  .text,
  input {
    flex: 1;
    min-width: 0;
    height: 28px;
    padding: 0 6px;
    border: 0;
    border-radius: var(--radius-inset);
    background: none;
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-body);
    font-weight: 500;
    text-align: start;
    text-overflow: ellipsis;
    white-space: nowrap;
    overflow: hidden;
  }

  .text {
    cursor: text;
  }

  .text:hover {
    background: var(--color-fill-hover);
  }

  input {
    outline: 0;
    background: var(--color-field);
    box-shadow: var(--shadow-field-focus);
  }

  .badge {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 4px;
    padding: 2px 4px;
    color: var(--color-soft-mint-ink);
    font-size: var(--text-caption);
    font-weight: 650;
  }

  .action,
  .timer {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 6px;
    height: 28px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--radius-control-compact);
    background: none;
    color: var(--color-label-secondary);
    font: inherit;
    font-size: var(--text-label);
    cursor: pointer;
  }

  .timer {
    background: var(--color-fill);
    color: var(--color-text);
    font-variant-numeric: tabular-nums;
    font-weight: 600;
  }

  .action:hover,
  .timer:hover {
    background: var(--color-fill-hover);
    color: var(--color-text);
  }

  .action :global(.ui-keys) {
    opacity: 0.7;
  }

  .ring {
    --share: 0;

    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: conic-gradient(
      var(--color-soft-mint) calc(var(--share) * 360deg),
      var(--color-fill-strong) 0
    );
  }

  /* The bar shares its row with Margin and the guide: words go before the step does. */
  @container now (width < 760px) {
    .action :global(.ui-keys) {
      display: none;
    }
  }

  @container now (width < 600px) {
    .word {
      display: none;
    }
  }
</style>
