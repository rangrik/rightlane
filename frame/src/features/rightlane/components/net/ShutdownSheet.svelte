<script lang="ts">
  import type { Task } from "$domain/rightlane";
  import { newId } from "$domain/rightlane";
  import Button from "$shared/ui/Button";
  import { useRightLane } from "../../lib/context";
  import Sheet from "../common/Sheet.svelte";

  let { onclose }: { onclose: () => void } = $props();

  const { store, shell, page } = useRightLane();
  const id = $props.id();
  const lane = store.currentLane;
  let step = $state(1);
  let line = $state("");
  let caught = $state<string[]>([]);
  let tomorrow = $state(lane?.next || store.guessNext());
  const moved = $state<string[]>([]);

  const today = ["Today", "Tonight", "EOD"];
  const open = store.data.tasks.filter(
    (task) => !task.done && (task.mustToday || today.includes(task.due ?? "")),
  );
  const loose = $derived(
    open.map((task) => store.data.tasks.find((item) => item.id === task.id) ?? task),
  );

  function catchLine(event: KeyboardEvent) {
    if (event.key !== "Enter" || !line.trim()) return;
    event.preventDefault();
    const source = page.source();
    const result = store.catch(line, { lane: store.lane, ...(source ? { source } : {}) });
    if (result) caught.push(`${result.reading.title} → ${result.where}`);
    line = "";
  }

  function move(task: Task) {
    store.updateTask(task.id, { due: "Tomorrow", mustToday: false });
    moved.push(task.title);
  }

  function finish() {
    if (lane && tomorrow.trim()) store.setNext(lane.id, tomorrow.trim());
    const now = store.now();
    const date = new Date(now).toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
    const owed = store.data.tasks.filter((task) => !task.done && task.to);
    const body = [
      `# Shutdown, ${date}`,
      "",
      `**Tomorrow starts with:** ${tomorrow.trim() || "(not set)"}${lane ? ` (${lane.name})` : ""}`,
      "",
      ...(moved.length ? ["## Moved to tomorrow", ...moved.map((title) => `- ${title}`), ""] : []),
      ...(owed.length
        ? ["## Still owed", ...owed.map((task) => `- ${task.title} (to ${task.to})`), ""]
        : []),
      ...(caught.length
        ? ["## Caught on the way out", ...caught.map((item) => `- ${item}`), ""]
        : []),
    ].join("\n");
    store.saveNote({
      id: newId("daily"),
      folder: "daily",
      title: `Shutdown, ${date}`,
      body,
      at: now,
      ...(lane ? { lane: lane.id } : {}),
    });
    store.note("Shut down for the day");
    shell.toast("Shut down. Tomorrow's first step is saved. Go rest.");
    onclose();
  }
</script>

<Sheet title="Shut down for today" {onclose}>
  <ol class="steps" aria-label="Steps">
    <li class:on={step === 1}>Empty your head</li>
    <li class:on={step === 2}>Today's leftovers</li>
    <li class:on={step === 3}>Tomorrow's first step</li>
  </ol>

  {#if step === 1}
    <p class="lead">Anything still rattling around? Type it and press Return. It files itself.</p>
    <label class="sr-only" for="{id}-catch">Catch a thought</label>
    <!-- svelte-ignore a11y_autofocus -->
    <input
      id="{id}-catch"
      bind:value={line}
      autofocus
      placeholder="One line at a time…"
      onkeydown={catchLine}
    />
    {#if caught.length}
      <ul class="caught">
        {#each caught as item, index (index)}<li>{item}</li>{/each}
      </ul>
    {/if}
  {:else if step === 2}
    {#if loose.length === 0}
      <p class="lead">Nothing due today is left. Good.</p>
    {:else}
      <p class="lead">
        These were meant for today. Mark what got done; move the rest. No guilt either way.
      </p>
      <ul class="left">
        {#each loose as task (task.id)}
          <li>
            <span class:done={task.done || moved.includes(task.title)}>{task.title}</span>
            {#if task.done}
              <em>Done</em>
            {:else if moved.includes(task.title)}
              <em>Tomorrow</em>
            {:else}
              <Button onclick={() => store.completeTask(task.id)}>Done</Button>
              <Button onclick={() => move(task)}>Tomorrow</Button>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  {:else}
    <p class="lead">
      Write the first step for tomorrow morning while you still remember. Start here will show it to
      you.
    </p>
    <label class="sr-only" for="{id}-tomorrow">Tomorrow's first step</label>
    <!-- svelte-ignore a11y_autofocus -->
    <textarea id="{id}-tomorrow" bind:value={tomorrow} rows="2" autofocus></textarea>
  {/if}

  {#snippet footer()}
    {#if step > 1}<Button variant="ghost" onclick={() => (step -= 1)}>Back</Button>{/if}
    {#if step < 3}
      <Button variant="primary" onclick={() => (step += 1)}>Next</Button>
    {:else}
      <Button variant="primary" onclick={finish}>Shut down</Button>
    {/if}
  {/snippet}
</Sheet>

<style>
  .steps {
    display: flex;
    gap: 6px;
    margin: 0 0 16px;
    padding: 0;
    list-style: none;
    counter-reset: step;
  }

  .steps li {
    flex: 1;
    padding-block-start: 6px;
    border-block-start: 3px solid var(--color-fill-strong);
    color: var(--color-muted);
    font-size: var(--text-caption);
    font-weight: 600;
  }

  .steps li.on {
    border-color: var(--color-lit);
    color: var(--color-text);
  }

  .lead {
    margin: 0 0 12px;
    color: var(--color-label-secondary);
    font-size: var(--text-body);
    line-height: 1.5;
  }

  input,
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
    resize: none;
  }

  input:focus,
  textarea:focus {
    box-shadow: var(--shadow-field-focus);
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 10px 0 0;
    padding: 0;
    list-style: none;
  }

  .caught li {
    color: var(--color-label-secondary);
    font-size: var(--text-label);
  }

  .left li {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 6px 6px 10px;
    border-radius: var(--radius-row);
    background: var(--color-fill);
    font-size: var(--text-body);
  }

  .left li span {
    flex: 1;
  }

  .left .done {
    color: var(--color-muted);
    text-decoration: line-through;
  }

  em {
    color: var(--color-muted);
    font-size: var(--text-label);
    font-style: normal;
  }
</style>
