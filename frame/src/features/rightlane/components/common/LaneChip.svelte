<script lang="ts">
  import type { Lane } from "$domain/rightlane";

  let { lane, size = "small" }: { lane: Lane; size?: "small" | "large" } = $props();
</script>

<span class="lane {size}" data-hue={lane.hue}><span class="dot"></span>{lane.name}</span>

<style>
  .lane {
    --hue: var(--color-soft-sky);
    --wash: var(--color-soft-sky-wash);
    --ink: var(--color-soft-sky-ink);

    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 5px;
    padding: 1px 7px 1px 6px;
    border-radius: var(--radius-capsule);
    background: var(--wash);
    color: var(--ink);
    font-size: var(--text-caption);
    font-weight: 600;
    white-space: nowrap;
  }

  .large {
    padding: 3px 10px 3px 8px;
    font-size: var(--text-label);
  }

  .dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--hue);
  }

  [data-hue="mint"] {
    --hue: var(--color-soft-mint);
    --wash: var(--color-soft-mint-wash);
    --ink: var(--color-soft-mint-ink);
  }

  [data-hue="lemon"] {
    --hue: var(--color-soft-lemon);
    --wash: var(--color-soft-lemon-wash);
    --ink: var(--color-soft-lemon-ink);
  }

  [data-hue="peach"] {
    --hue: var(--color-soft-peach);
    --wash: var(--color-soft-peach-wash);
    --ink: var(--color-soft-peach-ink);
  }

  [data-hue="rose"] {
    --hue: var(--color-soft-rose);
    --wash: var(--color-soft-rose-wash);
    --ink: var(--color-soft-rose-ink);
  }

  [data-hue="lilac"] {
    --hue: var(--color-soft-lilac);
    --wash: var(--color-soft-lilac-wash);
    --ink: var(--color-soft-lilac-ink);
  }
</style>
