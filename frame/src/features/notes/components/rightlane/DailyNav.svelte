<!-- Right Lane: over a daily note, its date in words and steps to the days
     either side. -->
<script lang="ts">
  import type { NoteSession } from "$domain/notes";
  import Icon from "$shared/ui/Icon";
  import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
  import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
  import * as m from "$shared/i18n/messages";
  import { isoDay, longDay, openDay, stepDay } from "../../lib/rightlane/daily";
  import { writeUnder } from "../../lib/rightlane/caret";

  let { session, date }: { session: NoteSession; date: Date } = $props();

  let today = $derived(isoDay(date) === isoDay(new Date()));
  let nav = $state<HTMLElement>();

  // Where each arrow leads: the nearest day with a note, or today. An
  // arrow with nowhere to go is disabled rather than making an empty note.
  let previous = $state<Date | null>(null);
  let next = $state<Date | null>(null);
  $effect(() => {
    const from = date;
    void session.items.length;
    let live = true;
    void Promise.all([stepDay(session, from, -1), stepDay(session, from, 1)]).then(
      ([back, ahead]) => {
        if (!live) return;
        previous = back;
        next = ahead;
      },
    );
    return () => {
      live = false;
    };
  });

  async function go(target: Date) {
    const root = nav?.closest(".notes-stage");
    if ((await openDay(session, target)) && root) await writeUnder(root, isoDay(target));
  }
</script>

<nav bind:this={nav} class="rl-daily" aria-label={m.rightlane_note_daily()}>
  <div class="daily-steps">
    <button
      type="button"
      class="daily-step"
      aria-label={m.rightlane_note_previous_day()}
      title={m.rightlane_note_previous_day()}
      disabled={!previous}
      onclick={() => previous && void go(previous)}
      ><Icon icon={ArrowLeft01Icon} size={15} /></button
    >
    {#if today}<span class="daily-today">{m.rightlane_note_today()}</span>{:else}<button
        type="button"
        class="daily-step text"
        onclick={() => void go(new Date())}>{m.rightlane_note_go_today()}</button
      >{/if}
    <button
      type="button"
      class="daily-step"
      aria-label={m.rightlane_note_next_day()}
      title={m.rightlane_note_next_day()}
      disabled={!next}
      onclick={() => next && void go(next)}><Icon icon={ArrowRight01Icon} size={15} /></button
    >
  </div>
  <span class="daily-date">{longDay(date)}</span>
</nav>

<style>
  .rl-daily {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-block-end: 4px;
    font-size: var(--text-label);
  }

  .daily-steps {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .daily-date {
    color: var(--color-faint);
  }

  .daily-today {
    padding-inline: 8px;
    color: var(--color-accent);
    font-weight: 600;
  }

  .daily-step {
    display: grid;
    place-items: center;
    min-width: 28px;
    height: 28px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-row);
    background: transparent;
    color: var(--color-muted);
    font: inherit;
    cursor: default;
    transition: background-color var(--motion-instant) var(--ease-smooth);
  }

  .daily-step.text {
    padding-inline: 8px;
    font-weight: 500;
  }

  .daily-step:hover {
    background: var(--color-fill);
    color: var(--color-text);
  }

  .daily-step:focus-visible {
    outline: 2px solid var(--color-ring);
    outline-offset: -2px;
  }

  .daily-step:disabled {
    background: transparent;
    color: var(--color-muted);
    opacity: 0.35;
  }
</style>
