<script lang="ts">
  import { bareMinimum } from "$domain/rightlane";
  import Button from "$shared/ui/Button";
  import { useRightLane } from "../../lib/context";
  import Sheet from "../common/Sheet.svelte";
  import TaskRow from "../ends/TaskRow.svelte";

  let { onclose }: { onclose: () => void } = $props();

  const { store } = useRightLane();
  // Fixed when the sheet opens, so ticking one off doesn't pull another in.
  const picked = bareMinimum(store.data.tasks);
  const must = $derived(
    picked.must.map((task) => store.data.tasks.find((item) => item.id === task.id) ?? task),
  );
  const left = $derived(must.filter((task) => !task.done).length);
  let showLater = $state(false);
</script>

<Sheet title="Bare minimum for today" {onclose}>
  <p class="lead">
    {#if must.length === 0}
      Nothing has to happen today. Pick one small thing, or rest.
    {:else if left === 0}
      All done. Everything else can wait. That's a good day, even if it didn't feel like one.
    {:else}
      Only these {must.length === 1 ? "one thing" : `${must.length} things`} break if they don't happen
      today. Do them, and the day counts.
    {/if}
  </p>
  <ul>
    {#each must as task (task.id)}
      <TaskRow {task} showStep />
    {/each}
  </ul>
  {#if picked.later.length}
    <button type="button" class="later" onclick={() => (showLater = !showLater)}>
      {picked.later.length} other things can wait. Nothing was moved.
      <span>{showLater ? "Hide" : "Show"}</span>
    </button>
    {#if showLater}
      <ul class="dim">
        {#each picked.later as task (task.id)}
          <TaskRow {task} />
        {/each}
      </ul>
    {/if}
  {/if}
  {#snippet footer()}
    <Button variant="primary" onclick={onclose}>Got it</Button>
  {/snippet}
</Sheet>

<style>
  .lead {
    margin: 0 0 14px;
    color: var(--color-label-secondary);
    font-size: var(--text-body);
    line-height: 1.5;
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .dim {
    opacity: 0.7;
  }

  .later {
    display: flex;
    gap: 6px;
    margin: 16px 0 8px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-muted);
    font: inherit;
    font-size: var(--text-label);
    text-align: start;
    cursor: pointer;
  }

  .later span {
    color: var(--color-text);
    font-weight: 600;
  }
</style>
