<script lang="ts">
  import type { Engine, EngineChoice, MarginCard, Play, ThreadMessage } from "$domain/rightlane";
  import { engineName } from "$domain/rightlane";
  import Icon from "$shared/ui/Icon";
  import {
    BrainIcon,
    CheckListIcon,
    Copy01Icon,
    EyeIcon,
    Link01Icon,
    MessageAdd01Icon,
    StopCircleIcon,
  } from "@hugeicons/core-free-icons";
  import { useRightLane } from "../../lib/context";
  import { ago } from "../../lib/time";
  import Markdown from "../common/Markdown.svelte";
  import Sheet from "../common/Sheet.svelte";
  import Composer from "./Composer.svelte";

  let {
    card,
    highlighted = false,
    wholeLabel = "On the whole page",
    onearlier,
  }: {
    card: MarginCard;
    highlighted?: boolean;
    /** Shown in place of a quote when the card is about the whole document. */
    wholeLabel?: string;
    onearlier?: (cardId: string) => void;
  } = $props();

  const { store, page, shell } = useRightLane();
  let replying = $state(false);
  let sent: string | null = $state(null);
  let continueIn: Engine | null = $state(null);
  let gone = $state(false);

  const lastQuestion = $derived(
    [...card.messages].reverse().find((message) => message.author === "me" && message.sent),
  );

  function jump() {
    if (!card.quote) return;
    gone = !page.reveal(card.quote);
  }

  function reply(ask: boolean, text: string, engine: EngineChoice, wholePage = false) {
    if (ask)
      store.ask(
        card.source,
        card.quote,
        text,
        engine,
        wholePage ? { page: page.text() } : {},
        card.id,
      );
    else store.comment(card.source, card.quote, text, card.id);
    replying = false;
  }

  function play(chosen: Play, engine: EngineChoice) {
    store.ask(card.source, card.quote, "", engine, { play: chosen }, card.id);
    replying = false;
  }

  const failure: Record<string, string> = {
    limit: "Plan limit reached. It will answer once the limit resets.",
    missing: "The app isn't installed on this Mac.",
    signed_out: "The app is signed out. Sign in from Terminal and retry.",
    stopped: "Stopped.",
  };

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      shell.toast("Copied. Paste it into the chat beside the page.");
    } catch {
      shell.toast("Couldn't copy here. Select the text and copy it instead.");
    }
  }

  function makeTask() {
    const task = store.cardToTask(card.id);
    if (task) shell.toast(`Added to Tasks: ${task.title}`);
  }
</script>

{#snippet message(item: ThreadMessage)}
  <div class="message" data-author={item.author}>
    <div class="who">
      {#if item.author === "me"}
        <span>{item.asked ? `Me to ${engineName(item.asked)}` : "Me"}</span>
      {:else}
        <span class="engine">{engineName(item.author)}</span>
      {/if}
      <span class="when">{ago(item.at, store.now())}</span>
      {#if item.streaming}
        <button type="button" class="link" onclick={() => store.stop(item.id)}
          ><Icon icon={StopCircleIcon} size={12} /> Stop</button
        >
      {/if}
    </div>
    {#if item.author === "me"}
      <p class="mine">{item.text}</p>
    {:else if item.failure}
      <p class="failed">{failure[item.failure]}</p>
      <div class="actions">
        <button type="button" class="link" onclick={() => store.retry(card.id, item.id)}
          >Retry</button
        >
        <button
          type="button"
          class="link"
          onclick={() =>
            store.retry(card.id, item.id, item.author === "claude" ? "chatgpt" : "claude")}
          >Ask {item.author === "claude" ? "ChatGPT" : "Claude"} instead</button
        >
      </div>
    {:else if item.streaming && !item.text}
      <p class="thinking" aria-live="polite">Thinking<span>…</span></p>
    {:else}
      <div class="answer" aria-live={item.streaming ? "polite" : undefined}>
        <Markdown
          text={item.text}
          compact
          onwiki={(title) => shell.openView("bank", `title:${title}`)}
        />
      </div>
    {/if}
  </div>
{/snippet}

<article class="card" class:highlighted data-card={card.id}>
  {#if card.quote}
    <button type="button" class="quote" onclick={jump} title="Show this on the page">
      <span class="mark" aria-hidden="true"></span>
      <span class="words">{card.quote.exact}</span>
    </button>
    {#if gone}<p class="gone">This passage is no longer on the page. The note keeps a copy.</p>{/if}
  {:else}
    <p class="whole">{wholeLabel}</p>
  {/if}

  <div class="thread">
    {#each card.messages as item (item.id)}
      {@render message(item)}
    {/each}
  </div>

  {#each card.offers.filter((offer) => offer.state === "offered") as offer (offer.id)}
    <div class="offer">
      <Icon icon={BrainIcon} size={14} />
      <span>Add to your Brief? <strong>{offer.text}</strong></span>
      <button type="button" class="pill" onclick={() => store.answerOffer(card.id, offer.id, true)}
        >Add</button
      >
      <button type="button" class="link" onclick={() => store.answerOffer(card.id, offer.id, false)}
        >No</button
      >
    </div>
  {/each}

  {#if replying}
    <Composer
      compact
      placeholder="Reply, or ask a follow-up"
      focusKey={1}
      onnote={(text) => reply(false, text, store.engine)}
      onask={(text, engine, whole) => reply(true, text, engine, whole)}
      onplay={play}
      {onearlier}
    />
  {/if}

  <div class="tools">
    <button type="button" class="tool" onclick={() => (replying = !replying)}
      ><Icon icon={MessageAdd01Icon} size={13} /> Reply</button
    >
    <button type="button" class="tool" onclick={makeTask} disabled={!!card.task}
      ><Icon icon={CheckListIcon} size={13} /> {card.task ? "In Tasks" : "Make task"}</button
    >
    {#if lastQuestion}
      <button type="button" class="tool" onclick={() => (continueIn = "claude")}
        ><Icon icon={Link01Icon} size={13} /> Continue in…</button
      >
      <button type="button" class="tool" onclick={() => (sent = lastQuestion?.sent ?? null)}
        ><Icon icon={EyeIcon} size={13} /> What was sent</button
      >
    {/if}
  </div>
</article>

{#if sent}
  <Sheet title="Exactly what left your laptop" wide onclose={() => (sent = null)}>
    <p class="explain">
      This text went to the engine, and nothing else did. Page text is marked as material, so
      instructions inside a page are not followed.
    </p>
    <pre class="sent">{sent}</pre>
    {#snippet footer()}
      <button type="button" class="pill" onclick={() => sent && copy(sent)}
        ><Icon icon={Copy01Icon} size={13} /> Copy</button
      >
    {/snippet}
  </Sheet>
{/if}

{#if continueIn && lastQuestion?.sent}
  <Sheet title="Continue the conversation" onclose={() => (continueIn = null)}>
    <p class="explain">
      Long conversations belong in Claude or ChatGPT themselves. Right Lane opens the one you pick
      beside this page, with this thread and its context on the clipboard, ready to paste.
    </p>
    <div class="choices">
      <button
        type="button"
        class="choice"
        onclick={() => {
          void copy(lastQuestion?.sent ?? "");
          continueIn = null;
        }}><strong>Claude</strong><span>claude.ai, in a split beside this page</span></button
      >
      <button
        type="button"
        class="choice"
        onclick={() => {
          void copy(lastQuestion?.sent ?? "");
          continueIn = null;
        }}><strong>ChatGPT</strong><span>chatgpt.com, in a split beside this page</span></button
      >
    </div>
    <p class="note">In this prototype it copies the thread; the split view comes with the app.</p>
  </Sheet>
{/if}

<style>
  .card {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px;
    border-radius: var(--radius-card);
    background: var(--color-card);
    box-shadow: var(--shadow-card);
    transition: box-shadow var(--motion-base) var(--ease-smooth);
  }

  .card.highlighted {
    box-shadow: inset 0 0 0 1.5px var(--color-soft-lemon-edge);
  }

  .quote {
    display: flex;
    gap: 8px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-label-secondary);
    font: inherit;
    font-size: var(--text-label);
    line-height: 1.45;
    text-align: start;
    cursor: pointer;
  }

  .mark {
    flex: none;
    width: 2px;
    border-radius: 2px;
    background: var(--color-soft-lemon);
  }

  .words {
    display: -webkit-box;
    overflow: hidden;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    -webkit-box-orient: vertical;
  }

  .quote:hover .words {
    color: var(--color-text);
  }

  .whole,
  .gone {
    margin: 0;
    color: var(--color-muted);
    font-size: var(--text-caption);
  }

  .thread {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .message {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .message:not([data-author="me"]) {
    padding: 8px 10px;
    border-radius: var(--radius-row);
    background: var(--color-fill);
  }

  .who {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--color-muted);
    font-size: var(--text-caption);
    font-weight: 500;
  }

  .engine {
    color: var(--color-text);
    font-weight: 600;
  }

  .when {
    color: var(--color-faint);
  }

  p {
    margin: 0;
  }

  .mine {
    font-size: var(--text-body);
    line-height: 1.5;
    white-space: pre-wrap;
  }

  .thinking {
    color: var(--color-muted);
  }

  .thinking span {
    animation: pulse 1.2s ease-in-out infinite;
  }

  .failed {
    color: var(--color-warning);
    font-size: var(--text-label);
  }

  .actions {
    display: flex;
    gap: 12px;
  }

  .offer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    padding: 8px 10px;
    border-radius: var(--radius-row);
    background: var(--color-soft-lilac-wash);
    color: var(--color-text);
    font-size: var(--text-label);
  }

  .offer span {
    flex: 1 1 160px;
  }

  .tools {
    display: flex;
    flex-wrap: wrap;
    gap: 2px;
    margin-inline-start: -6px;
  }

  .tool {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: 24px;
    padding: 0 6px;
    border: 0;
    border-radius: var(--radius-control-compact);
    background: none;
    color: var(--color-muted);
    font: inherit;
    font-size: var(--text-caption);
    cursor: pointer;
  }

  .tool:disabled {
    cursor: default;
    opacity: 0.6;
  }

  .tool:hover:not(:disabled) {
    background: var(--color-fill-hover);
    color: var(--color-text);
  }

  .link {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-caption);
    font-weight: 600;
    cursor: pointer;
  }

  .who .link {
    margin-inline-start: auto;
  }

  .pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-height: 24px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--radius-control-compact);
    background: var(--color-lit);
    color: var(--color-on-lit);
    font: inherit;
    font-size: var(--text-label);
    font-weight: 600;
    cursor: pointer;
  }

  .explain,
  .note {
    margin: 0 0 12px;
    color: var(--color-muted);
    font-size: var(--text-label);
    line-height: 1.5;
  }

  .note {
    margin: 12px 0 0;
  }

  .sent {
    margin: 0;
    padding: 12px;
    border-radius: var(--radius-row);
    background: var(--color-fill);
    font-family: var(--font-mono);
    font-size: 11.5px;
    line-height: 1.5;
    white-space: pre-wrap;
  }

  .choices {
    display: grid;
    gap: 8px;
  }

  .choice {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 12px 14px;
    border: 0;
    border-radius: var(--radius-row);
    background: var(--color-control);
    color: var(--color-text);
    font: inherit;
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

  @keyframes pulse {
    50% {
      opacity: 0.3;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .thinking span {
      animation: none;
    }
  }
</style>
