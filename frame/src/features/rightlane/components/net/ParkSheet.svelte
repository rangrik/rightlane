<script lang="ts">
  import Button from "$shared/ui/Button";
  import { useRightLane } from "../../lib/context";
  import Sheet from "../common/Sheet.svelte";

  let { onclose }: { onclose: () => void } = $props();

  const { store, shell } = useRightLane();
  const id = $props.id();
  const lane = store.currentLane;
  const tabs = store.tabsIn(store.lane);
  let note = $state(store.guessNext());
  let keep = $state(Object.fromEntries(tabs.map((tab) => [tab.id, true])));
  const chosen = $derived(tabs.filter((tab) => keep[tab.id]));

  function park() {
    const set = store.park(note, chosen);
    if (!set) return;
    shell.toast(`Parked ${set.tabs.length} tabs. They come back with your note.`, () => {
      store.unpark(set.id);
    });
    onclose();
  }
</script>

<Sheet title={`Park ${lane?.name ?? "this lane"}`} {onclose}>
  {#if tabs.length === 0}
    <p class="lead">No open tabs in this lane. Nothing to park.</p>
  {:else}
    <p class="lead">
      The tabs close, and come back together with this note. Leaving costs one key; coming back
      costs nothing.
    </p>
    <label class="label" for="{id}-note">Where to pick up</label>
    <!-- svelte-ignore a11y_autofocus -->
    <textarea id="{id}-note" bind:value={note} rows="2" autofocus></textarea>
    <p class="hint">A guess from what you were doing. Change it if it's wrong.</p>

    <fieldset>
      <legend class="label">Tabs</legend>
      {#each tabs as tab (tab.id)}
        <label class="tab">
          <input type="checkbox" bind:checked={keep[tab.id]} />
          <span class="title">{tab.source.title}</span>
          {#if tab.read > 0.02}<span class="read">{Math.round(tab.read * 100)}% read</span>{/if}
        </label>
      {/each}
    </fieldset>
  {/if}
  {#snippet footer()}
    <Button variant="ghost" onclick={onclose}>Cancel</Button>
    <Button variant="primary" disabled={!chosen.length} onclick={park}>
      Park {chosen.length}
      {chosen.length === 1 ? "tab" : "tabs"}
    </Button>
  {/snippet}
</Sheet>

<style>
  .lead {
    margin: 0 0 14px;
    color: var(--color-label-secondary);
    font-size: var(--text-body);
    line-height: 1.5;
  }

  .label {
    display: block;
    margin-block-end: 6px;
    padding: 0;
    color: var(--color-muted);
    font-size: var(--text-caption);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  textarea {
    box-sizing: border-box;
    width: 100%;
    padding: 8px 10px;
    border: 0;
    border-radius: var(--radius-field);
    outline: 0;
    background: var(--color-field);
    box-shadow: var(--shadow-field);
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-body);
    line-height: 1.45;
    resize: none;
  }

  textarea:focus {
    box-shadow: var(--shadow-field-focus);
  }

  .hint {
    margin: 4px 0 16px;
    color: var(--color-faint);
    font-size: var(--text-caption);
  }

  fieldset {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0;
    padding: 0;
    border: 0;
  }

  .tab {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 30px;
    padding: 0 8px;
    border-radius: var(--radius-inset);
    font-size: var(--text-body);
    cursor: pointer;
  }

  .tab:hover {
    background: var(--row-hover);
  }

  .title {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .read {
    color: var(--color-muted);
    font-size: var(--text-caption);
  }
</style>
