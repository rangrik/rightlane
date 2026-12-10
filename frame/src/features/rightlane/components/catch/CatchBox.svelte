<script lang="ts">
  import type { CatchContext, CatchReading } from "$domain/rightlane";
  import Icon from "$shared/ui/Icon";
  import KeyHint from "$shared/ui/KeyHint";
  import {
    CheckListIcon,
    HelpCircleIcon,
    Idea01Icon,
    InboxIcon,
    Tick02Icon,
    UserIcon,
  } from "@hugeicons/core-free-icons";
  import { useRightLane } from "../../lib/context";
  import LaneChip from "../common/LaneChip.svelte";

  let {
    context,
    onclose,
  }: {
    /** Where the person is: the lane, the page and any selected text. */
    context: CatchContext;
    onclose: () => void;
  } = $props();

  const { store, shell } = useRightLane();
  const id = $props.id();
  let line = $state("");
  let field: HTMLInputElement | undefined = $state();

  const reading = $derived(line.trim() ? store.read(line) : null);
  const lane = $derived(store.laneOf(context.lane));

  $effect(() => {
    field?.focus();
  });

  const kinds = {
    thought: { icon: Idea01Icon, label: "Thought", where: "Inbox" },
    question: { icon: HelpCircleIcon, label: "Question", where: "Inbox, to answer later" },
    task: { icon: CheckListIcon, label: "Task", where: "Tasks" },
    promise: { icon: UserIcon, label: "Promise", where: "Tasks, as a promise" },
    decision: { icon: Tick02Icon, label: "Decision", where: "Decisions log in your Brief" },
  } as const;

  function describe(read: CatchReading) {
    const parts: string[] = [kinds[read.kind].label];
    if (read.to) parts.push(`to ${read.to}`);
    if (read.due) parts.push(`due ${read.due}`);
    return parts.join(" ");
  }

  function save() {
    const caught = store.catch(line, context);
    if (!caught) return;
    shell.toast(`Caught. Saved to ${caught.where}.`, caught.undo);
    line = "";
    onclose();
  }

  function keydown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onclose();
    } else if (event.key === "Enter" && !event.isComposing) {
      event.preventDefault();
      save();
    }
  }
</script>

<div class="scrim" role="presentation" onclick={onclose}></div>
<div class="catch" role="dialog" aria-modal="true" aria-labelledby="{id}-label">
  <div class="field">
    <Icon icon={InboxIcon} size={18} />
    <label id="{id}-label" class="sr-only" for="{id}-input">Catch a thought</label>
    <input
      id="{id}-input"
      bind:this={field}
      bind:value={line}
      placeholder="Catch it before it's gone…"
      autocomplete="off"
      spellcheck="true"
      onkeydown={keydown}
    />
  </div>

  <div class="reading" aria-live="polite">
    {#if reading}
      {@const kind = kinds[reading.kind]}
      <span class="kind" data-kind={reading.kind}
        ><Icon icon={kind.icon} size={13} /> {describe(reading)}</span
      >
      <span class="where">goes to {kind.where}</span>
    {:else}
      <span class="tip"
        >Type anything. Start with <code>todo:</code>, <code>decided:</code> or <code>owe:</code>,
        or end with a date or <code>?</code>, and it files itself.</span
      >
    {/if}
  </div>

  <footer>
    {#if lane}<LaneChip {lane} />{/if}
    {#if context.source}<span class="from">from {context.source.title}</span>{/if}
    {#if context.selection}<span class="from">· with the selected text</span>{/if}
    <span class="grow"></span>
    <span class="keys"><KeyHint keys={["↩"]} /> save <KeyHint keys={["esc"]} /> close</span>
  </footer>
</div>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    z-index: 50;
    background: color-mix(in srgb, var(--color-canvas) 35%, transparent);
  }

  .catch {
    position: fixed;
    inset-block-start: 22vh;
    inset-inline-start: 50%;
    z-index: 51;
    display: flex;
    flex-direction: column;
    width: min(560px, calc(100vw - 32px));
    border-radius: var(--radius-panel);
    background: var(--color-float);
    box-shadow: var(--shadow-overlay);
    translate: -50% 0;
    animation: drop var(--motion-fast) var(--ease-out);
  }

  .field {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 14px 18px 8px;
    color: var(--color-muted);
  }

  input {
    flex: 1;
    min-width: 0;
    padding: 0;
    border: 0;
    outline: 0;
    background: none;
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-object-title);
  }

  input::placeholder {
    color: var(--color-faint);
  }

  .reading {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    min-height: 28px;
    padding: 0 18px 10px 46px;
    font-size: var(--text-label);
  }

  .kind {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 2px 8px;
    border-radius: var(--radius-capsule);
    background: var(--color-fill);
    font-weight: 600;
  }

  .kind[data-kind="task"] {
    background: var(--color-soft-sky-wash);
    color: var(--color-soft-sky-ink);
  }

  .kind[data-kind="promise"] {
    background: var(--color-soft-peach-wash);
    color: var(--color-soft-peach-ink);
  }

  .kind[data-kind="decision"] {
    background: var(--color-soft-mint-wash);
    color: var(--color-soft-mint-ink);
  }

  .kind[data-kind="question"] {
    background: var(--color-soft-lilac-wash);
    color: var(--color-soft-lilac-ink);
  }

  .where,
  .tip {
    color: var(--color-muted);
  }

  code {
    padding: 0 3px;
    border-radius: 4px;
    background: var(--color-code-chip);
    color: var(--color-code-chip-ink);
    font-family: var(--font-mono);
    font-size: 11px;
  }

  footer {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    padding: 8px 14px 10px 18px;
    border-block-start: 1px solid var(--color-border);
    color: var(--color-muted);
    font-size: var(--text-caption);
  }

  .from {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .grow {
    flex: 1;
  }

  .keys {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 4px;
  }

  @keyframes drop {
    from {
      opacity: 0;
      transform: translateY(-6px) scale(0.98);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .catch {
      animation: none;
    }
  }
</style>
