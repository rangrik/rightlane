<script lang="ts">
  import { bareMinimum } from "$domain/rightlane";
  import Button from "$shared/ui/Button";
  import Icon from "$shared/ui/Icon";
  import Switch from "$shared/ui/Switch";
  import { ArrowRight01Icon, SunCloud01Icon } from "@hugeicons/core-free-icons";
  import { useRightLane } from "../../lib/context";
  import Markdown from "../common/Markdown.svelte";
  import Sheet from "../common/Sheet.svelte";

  let {
    onclose,
    onstart,
  }: {
    onclose: () => void;
    /** Goes to the lane and its first page. */
    onstart: (lane: string) => void;
  } = $props();

  const { store } = useRightLane();
  const lastShutdown = [...store.data.notes]
    .filter((note) => note.folder === "daily")
    .sort((a, b) => b.at - a.at)[0];
  const lane = store.laneOf(lastShutdown?.lane) ?? store.currentLane;
  const { must } = bareMinimum(store.data.tasks);
  const greeting = (() => {
    const hour = new Date(store.now()).getHours();
    return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  })();
</script>

<Sheet title={`${greeting}. Start here.`} {onclose}>
  <div class="start">
    <section class="first">
      <span class="label"
        ><Icon icon={SunCloud01Icon} size={14} /> Your first step, from last night</span
      >
      <p>{lane?.next || "Nothing saved. Pick one small thing below."}</p>
      {#if lane}<span class="lane">in {lane.name}</span>{/if}
    </section>

    {#if must.length}
      <section>
        <span class="label">Must happen today</span>
        <ul>
          {#each must as task (task.id)}
            <li>
              {task.title}{#if task.to}<em>{` · owed to ${task.to}`}</em>{/if}
            </li>
          {/each}
        </ul>
      </section>
    {/if}

    {#if lastShutdown}
      <details>
        <summary>Last night's shutdown note</summary>
        <div class="note"><Markdown text={lastShutdown.body} compact /></div>
      </details>
    {/if}

    <div class="rough">
      <Switch
        label="Feeling scattered? Turn on Rough day"
        description="Fewer choices, bigger nudges, a check-in after each focus round."
        checked={store.roughDay}
        onchange={(on) => (store.roughDay = on)}
      />
    </div>
  </div>
  {#snippet footer()}
    <Button variant="ghost" onclick={onclose}>Later</Button>
    <Button variant="primary" onclick={() => lane && onstart(lane.id)}>
      Start <Icon icon={ArrowRight01Icon} size={14} />
    </Button>
  {/snippet}
</Sheet>

<style>
  .start {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .label {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--color-muted);
    font-size: var(--text-caption);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .first {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 12px 14px;
    border-radius: var(--radius-card);
    background: var(--color-soft-lemon-wash);
  }

  .first p {
    margin: 0;
    font-size: var(--text-object-title);
    font-weight: 600;
    line-height: 1.35;
  }

  .lane {
    color: var(--color-soft-lemon-ink);
    font-size: var(--text-label);
    font-weight: 600;
  }

  ul {
    margin: 6px 0 0;
    padding-inline-start: 18px;
    font-size: var(--text-body);
    line-height: 1.6;
  }

  em {
    color: var(--color-muted);
    font-style: normal;
  }

  summary {
    color: var(--color-label-secondary);
    font-size: var(--text-label);
    cursor: pointer;
  }

  .note {
    margin-block-start: 8px;
    padding: 10px 12px;
    border-radius: var(--radius-row);
    background: var(--color-fill);
    font-size: var(--text-label);
  }

  .rough {
    padding-block-start: 12px;
    border-block-start: 1px solid var(--color-border);
  }
</style>
