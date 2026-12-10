<script lang="ts">
  import type { EngineChoice } from "$domain/rightlane";
  import { useRightLane } from "../../lib/context";

  const { store } = useRightLane();
  const options: Array<{ value: EngineChoice; label: string }> = [
    { value: "claude", label: "Claude" },
    { value: "chatgpt", label: "ChatGPT" },
    { value: "both", label: "Both" },
  ];
  const ready = (value: EngineChoice) =>
    value === "both"
      ? store.engines.every((engine) => engine.ready)
      : store.engines.some((engine) => engine.engine === value && engine.ready);
</script>

<div class="engines" role="radiogroup" aria-label="Who answers">
  {#each options as option (option.value)}
    <button
      type="button"
      role="radio"
      aria-checked={store.engine === option.value}
      disabled={!ready(option.value)}
      onclick={() => (store.engine = option.value)}>{option.label}</button
    >
  {/each}
</div>

<style>
  .engines {
    display: inline-flex;
    padding: 2px;
    border-radius: var(--radius-control-compact);
    background: var(--color-fill);
  }

  button {
    min-height: 22px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--radius-control-compact);
    background: none;
    color: var(--color-muted);
    font: inherit;
    font-size: var(--text-caption);
    font-weight: 500;
    cursor: pointer;
  }

  button[aria-checked="true"] {
    background: var(--segment-thumb);
    box-shadow: var(--shadow-segment-thumb);
    color: var(--color-text);
  }

  button:disabled {
    opacity: 0.4;
    cursor: default;
  }

  button:focus-visible {
    outline: 2px solid var(--color-ring);
    outline-offset: 1px;
  }
</style>
