<script lang="ts">
  import type { Task } from "$domain/rightlane";
  import Button from "$shared/ui/Button";
  import Icon from "$shared/ui/Icon";
  import { CheckListIcon, Moon02Icon, ParkingAreaSquareIcon } from "@hugeicons/core-free-icons";
  import { tick } from "svelte";
  import { useRightLane } from "../../lib/context";
  import { ago } from "../../lib/time";
  import LaneChip from "../common/LaneChip.svelte";
  import TaskRow from "./TaskRow.svelte";

  let {
    focus = null,
    onshutdown,
    onunpark,
  }: {
    focus?: string | null;
    onshutdown: () => void;
    /** Brings a parked set back as tabs. */
    onunpark: (id: string) => void;
  } = $props();

  const { store } = useRightLane();
  let lit: string | null = $state(null);
  let showDone = $state(false);

  const SOON = ["Today", "Tonight", "EOD", "Tomorrow"];
  const open = $derived(store.data.tasks.filter((task) => !task.done));
  const promises = $derived(open.filter((task) => task.to));
  const soon = $derived(
    open.filter((task) => !task.to && (task.mustToday || SOON.includes(task.due ?? ""))),
  );
  const rest = $derived(open.filter((task) => !promises.includes(task) && !soon.includes(task)));
  const done = $derived(store.data.tasks.filter((task) => task.done));
  const unanswered = $derived(
    store.data.cards.filter((card) =>
      card.messages.some((message) => message.failure && message.failure !== "stopped"),
    ),
  );

  $effect(() => {
    if (!focus) return;
    lit = focus;
    void tick().then(() =>
      document
        .querySelector(`[data-task="${CSS.escape(focus)}"]`)
        ?.scrollIntoView({ block: "center" }),
    );
    const timer = setTimeout(() => (lit = null), 2400);
    return () => clearTimeout(timer);
  });
</script>

{#snippet group(title: string, about: string, tasks: Task[])}
  {#if tasks.length}
    <section>
      <header>
        <h2>{title} <span class="n">{tasks.length}</span></h2>
        <span>{about}</span>
      </header>
      <ul>
        {#each tasks as task (task.id)}
          <TaskRow {task} lit={lit === task.id} showStep={store.roughDay} />
        {/each}
      </ul>
    </section>
  {/if}
{/snippet}

<div class="ends">
  <header class="top">
    <div>
      <h1><Icon icon={CheckListIcon} size={18} /> Loose ends</h1>
      <p>Everything you said you'd do, in one place. Caught lines land here on their own.</p>
    </div>
    <Button onclick={onshutdown}><Icon icon={Moon02Icon} size={14} /> Shut down for today</Button>
  </header>

  {@render group("Owed to people", "Promises you made. These hurt most when dropped.", promises)}
  {@render group("Due soon", "Today, tonight and tomorrow.", soon)}

  {#if unanswered.length}
    <section>
      <header>
        <h2>Questions still waiting <span class="n">{unanswered.length}</span></h2>
        <span>Asked, but the answer didn't arrive.</span>
      </header>
      <ul>
        {#each unanswered as card (card.id)}
          <li class="plain">
            <span>{card.messages.find((message) => message.author === "me")?.text}</span>
            <span class="meta">on {card.source.title}</span>
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  {#if store.data.parked.length}
    <section>
      <header>
        <h2>Parked <span class="n">{store.data.parked.length}</span></h2>
        <span>Tabs you set aside, with a note on where to pick up.</span>
      </header>
      <ul>
        {#each store.data.parked as set (set.id)}
          {@const lane = store.laneOf(set.lane)}
          <li class="plain parked">
            <Icon icon={ParkingAreaSquareIcon} size={16} />
            <div class="park-body">
              <span class="note">“{set.note || "No note"}”</span>
              <span class="meta">
                {#if lane}<LaneChip {lane} />{/if}
                {set.tabs.length}
                {set.tabs.length === 1 ? "tab" : "tabs"} · parked {ago(set.at, store.now())}
              </span>
            </div>
            <Button onclick={() => onunpark(set.id)}>Pick up</Button>
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  {@render group("Everything else", "No date. Nothing here is on fire.", rest)}

  {#if done.length}
    <button type="button" class="toggle" onclick={() => (showDone = !showDone)}
      >{showDone ? "Hide" : "Show"} {done.length} done</button
    >
    {#if showDone}
      <ul>
        {#each done as task (task.id)}
          <TaskRow {task} />
        {/each}
      </ul>
    {/if}
  {/if}
</div>

<style>
  .ends {
    max-width: 760px;
    height: 100%;
    margin: 0 auto;
    padding: 28px 32px 60px;
    overflow-y: auto;
  }

  .top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 20px;
  }

  h1 {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    font-size: var(--text-title);
    font-weight: 650;
  }

  .top p {
    margin: 6px 0 0;
    color: var(--color-label-secondary);
    font-size: var(--text-body);
  }

  section {
    margin-block-start: 24px;
  }

  section header {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 10px;
    margin-block-end: 8px;
  }

  h2 {
    margin: 0;
    font-size: var(--text-page-title);
    font-weight: 600;
  }

  .n {
    margin-inline-start: 2px;
    color: var(--color-faint);
    font-weight: 500;
  }

  section header > span {
    color: var(--color-muted);
    font-size: var(--text-caption);
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .plain {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 9px 12px;
    border-radius: var(--radius-row);
    background: var(--color-fill);
    font-size: var(--text-body);
  }

  .parked {
    flex-direction: row;
    align-items: center;
    gap: 10px;
    color: var(--color-label-secondary);
  }

  .park-body {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
    color: var(--color-text);
  }

  .meta {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--color-muted);
    font-size: var(--text-caption);
  }

  .toggle {
    margin-block: 24px 8px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-muted);
    font: inherit;
    font-size: var(--text-label);
    cursor: pointer;
  }
</style>
