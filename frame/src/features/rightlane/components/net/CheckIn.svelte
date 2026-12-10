<script lang="ts">
  import { tinyStep } from "$domain/rightlane";
  import Button from "$shared/ui/Button";
  import { useRightLane } from "../../lib/context";
  import Sheet from "../common/Sheet.svelte";

  let {
    onclose,
    onpark,
    onuntangle,
  }: {
    onclose: () => void;
    onpark: () => void;
    /** Opens Desk with the stuck step, to talk it through. */
    onuntangle: () => void;
  } = $props();

  const { store, shell } = useRightLane();
  const lane = store.currentLane;
  let stuck = $state(false);
  let smaller: string | null = $state(null);

  function done() {
    store.note("Finished a focus round: done");
    shell.toast("Nice. Logged on the Trail. Say what's next in the Now bar.");
    onclose();
  }

  function again() {
    store.startFocus(25);
    onclose();
  }

  function shrink() {
    const next = lane?.next ?? "";
    const task = store.data.tasks.find((item) => !item.done && item.lane === lane?.id);
    smaller = task
      ? tinyStep(task)
      : `Spend five minutes on just the first part of “${next}”, then stop and check in.`;
  }

  function useSmaller() {
    if (lane && smaller) store.setNext(lane.id, smaller);
    store.startFocus(5);
    onclose();
  }
</script>

<Sheet title="Focus round over. How did it go?" {onclose}>
  <p class="lead">
    You were on: <strong>{lane?.next || "your current lane"}</strong>
  </p>
  {#if !stuck}
    <div class="choices">
      <button type="button" class="choice" onclick={done}>
        <strong>Done</strong><span>Log it and pick what's next.</span>
      </button>
      <button type="button" class="choice" onclick={again}>
        <strong>Still on it</strong><span>Another 25 minutes, same step.</span>
      </button>
      <button type="button" class="choice" onclick={() => (stuck = true)}>
        <strong>Stuck</strong><span>No judgment. Let's make it easier.</span>
      </button>
    </div>
  {:else}
    <div class="choices">
      {#if smaller}
        <div class="smaller">
          <span>Try just this:</span>
          <strong>{smaller}</strong>
          <Button variant="primary" onclick={useSmaller}>Do that, 5 minutes</Button>
        </div>
      {:else}
        <button type="button" class="choice" onclick={shrink}>
          <strong>Make the step smaller</strong><span>One thing you can do in five minutes.</span>
        </button>
      {/if}
      <button type="button" class="choice" onclick={onuntangle}>
        <strong>Talk it through</strong><span>Open Desk and untangle it with Claude.</span>
      </button>
      <button type="button" class="choice" onclick={onpark}>
        <strong>Park it for now</strong><span>Close the tabs with a note. Come back later.</span>
      </button>
    </div>
  {/if}
</Sheet>

<style>
  .lead {
    margin: 0 0 14px;
    color: var(--color-label-secondary);
    font-size: var(--text-body);
    line-height: 1.5;
  }

  .lead strong {
    color: var(--color-text);
  }

  .choices {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .choice {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 10px 14px;
    border: 0;
    border-radius: var(--radius-row);
    background: var(--color-control);
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-body);
    text-align: start;
    cursor: pointer;
  }

  .choice:hover {
    background: var(--color-control-hover);
  }

  .choice span {
    color: var(--color-muted);
    font-size: var(--text-label);
  }

  .smaller {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
    padding: 12px 14px;
    border-radius: var(--radius-row);
    background: var(--color-soft-mint-wash);
    font-size: var(--text-body);
    line-height: 1.45;
  }

  .smaller span {
    color: var(--color-muted);
    font-size: var(--text-label);
  }
</style>
