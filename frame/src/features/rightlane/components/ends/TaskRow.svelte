<script lang="ts">
  import type { Task } from "$domain/rightlane";
  import { tinyStep } from "$domain/rightlane";
  import Icon from "$shared/ui/Icon";
  import { Globe02Icon, Tick02Icon } from "@hugeicons/core-free-icons";
  import { useRightLane } from "../../lib/context";
  import LaneChip from "../common/LaneChip.svelte";

  let {
    task,
    lit = false,
    showStep = false,
    showLane = true,
  }: {
    task: Task;
    lit?: boolean;
    /** Rough day: the first tiny step is offered beside the task. */
    showStep?: boolean;
    showLane?: boolean;
  } = $props();

  const { store, shell } = useRightLane();
  let stepOpen = $state(false);
  const lane = $derived(showLane ? store.laneOf(task.lane) : undefined);
  const step = $derived(tinyStep(task));

  function toggle() {
    store.completeTask(task.id, !task.done);
    if (!task.done) return;
    shell.toast(task.to ? `Promise kept: ${task.title}` : `Done: ${task.title}`, () =>
      store.completeTask(task.id, false),
    );
  }
</script>

<li class="task" class:done={task.done} class:lit data-task={task.id}>
  <button
    type="button"
    class="check"
    role="checkbox"
    aria-checked={task.done}
    aria-label={task.done ? `Mark “${task.title}” not done` : `Mark “${task.title}” done`}
    onclick={toggle}
  >
    {#if task.done}<Icon icon={Tick02Icon} size={12} strokeWidth={2.4} />{/if}
  </button>
  <div class="body">
    <span class="title">{task.title}</span>
    <span class="meta">
      {#if task.mustToday && !task.done}<span class="must">Must happen today</span>{/if}
      {#if task.to}<span class="owed">Owed to {task.to}</span>{/if}
      {#if task.due}<span>{task.due}</span>{/if}
      {#if lane}<LaneChip {lane} />{/if}
      {#if task.source}
        <button
          type="button"
          class="source"
          onclick={() => task.source && shell.openUrl(task.source.url)}
          ><Icon icon={Globe02Icon} size={11} /> {task.source.title}</button
        >
      {/if}
    </span>
    {#if showStep && !task.done}
      {#if stepOpen || task.firstStep}
        <p class="step"><strong>First tiny step:</strong> {step}</p>
      {:else}
        <button type="button" class="ask-step" onclick={() => (stepOpen = true)}
          >Too big? Show a first tiny step</button
        >
      {/if}
    {/if}
  </div>
</li>

<style>
  .task {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 9px 12px;
    border-radius: var(--radius-row);
    background: var(--color-fill);
    transition: box-shadow var(--motion-base) var(--ease-smooth);
  }

  .task.lit {
    box-shadow: inset 0 0 0 1.5px var(--color-soft-sky-edge);
  }

  .check {
    display: grid;
    flex: none;
    place-items: center;
    width: 18px;
    height: 18px;
    margin-block-start: 1px;
    padding: 0;
    border: 1.5px solid var(--color-border-strong);
    border-radius: 50%;
    background: none;
    color: var(--color-on-lit);
    cursor: pointer;
  }

  .check:hover {
    border-color: var(--color-label-secondary);
  }

  .done .check {
    border-color: var(--color-success);
    background: var(--color-success);
  }

  .body {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }

  .title {
    font-size: var(--text-body);
    font-weight: 500;
    line-height: 1.4;
  }

  .done .title {
    color: var(--color-muted);
    text-decoration: line-through;
  }

  .meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    color: var(--color-muted);
    font-size: var(--text-caption);
  }

  .must {
    color: var(--color-danger);
    font-weight: 600;
  }

  .owed {
    color: var(--color-soft-peach-ink);
    font-weight: 600;
  }

  .source {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    max-width: 260px;
    overflow: hidden;
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-muted);
    font: inherit;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
  }

  .source:hover {
    color: var(--color-text);
    text-decoration: underline;
  }

  .step {
    margin: 4px 0 0;
    padding: 6px 8px;
    border-radius: var(--radius-inset);
    background: var(--color-soft-mint-wash);
    color: var(--color-text);
    font-size: var(--text-label);
    line-height: 1.45;
  }

  .ask-step {
    align-self: flex-start;
    margin-block-start: 2px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-soft-mint-ink);
    font: inherit;
    font-size: var(--text-caption);
    font-weight: 600;
    cursor: pointer;
  }
</style>
