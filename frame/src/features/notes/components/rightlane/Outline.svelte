<!-- Right Lane: the open note's headings beside it, to see its shape and
     jump around a long page. Read from the editor's own headings, so it
     follows every keystroke without parsing the note again. -->
<script lang="ts">
  import { untrack } from "svelte";
  import * as m from "$shared/i18n/messages";

  let { stage, version }: { stage: HTMLElement; version: number } = $props();

  type Entry = { level: number; text: string; element: HTMLElement };

  let entries = $state.raw<Entry[]>([]);
  let active = $state(-1);

  function scroller(): HTMLElement | null {
    return stage.querySelector<HTMLElement>(".stage-scroll");
  }

  function read() {
    const document = stage.querySelector<HTMLElement>(".note-document");
    if (!document) {
      entries = [];
      return;
    }
    const found: Entry[] = [];
    for (const [index, element] of [...document.children].entries()) {
      const match = /^H([1-6])$/u.exec(element.tagName);
      // The note's title is the page itself.
      if (!match || index === 0 || element.classList.contains("note-folded-away")) continue;
      const text = (element.textContent ?? "").trim();
      if (!text) continue;
      found.push({ level: Number(match[1]), text, element: element as HTMLElement });
    }
    entries = found;
    track();
  }

  /** The last heading at or above the top of the view. */
  function track() {
    const view = scroller();
    if (!view) return;
    const top = view.getBoundingClientRect().top + 72;
    let current = -1;
    entries.forEach((entry, index) => {
      if (entry.element.isConnected && entry.element.getBoundingClientRect().top <= top)
        current = index;
    });
    active = current;
  }

  $effect(() => {
    void version;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let observer: MutationObserver | null = null;
    let view: HTMLElement | null = null;
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(read, 160);
    };
    // The editor loads lazily; wait for its document to appear.
    const attach = () => {
      const document = stage.querySelector(".note-document");
      view = scroller();
      if (!document || !view) {
        timer = setTimeout(attach, 120);
        return;
      }
      read();
      observer = new MutationObserver(later);
      observer.observe(document, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["class"],
      });
      view.addEventListener("scroll", track, { passive: true });
    };
    untrack(attach);
    return () => {
      clearTimeout(timer);
      observer?.disconnect();
      view?.removeEventListener("scroll", track);
    };
  });

  function jump(entry: Entry) {
    const view = scroller();
    if (!view || !entry.element.isConnected) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const offset =
      entry.element.getBoundingClientRect().top - view.getBoundingClientRect().top - 24;
    // The caret follows, at the end of the heading, ready to write under it.
    const text = stage.querySelector<HTMLElement>(".note-document");
    if (text?.isContentEditable) {
      text.focus({ preventScroll: true });
      const range = document.createRange();
      range.selectNodeContents(entry.element);
      range.collapse(false);
      const selection = getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
    // Scroll last: moving the caret would cancel a smooth scroll begun first.
    view.scrollBy({ top: offset, behavior: reduce ? "auto" : "smooth" });
  }

  let base = $derived(Math.min(...entries.map((entry) => entry.level), 6));
</script>

{#if entries.length > 1}
  <nav class="rl-outline" aria-label={m.rightlane_note_outline()}>
    <h2>{m.rightlane_note_outline()}</h2>
    <ol>
      {#each entries as entry, index (index)}
        <li style:--depth={Math.min(entry.level - base, 3)}>
          <button
            type="button"
            class:active={index === active}
            aria-current={index === active ? "location" : undefined}
            onclick={() => jump(entry)}>{entry.text}</button
          >
        </li>
      {/each}
    </ol>
  </nav>
{/if}

<style>
  .rl-outline {
    position: absolute;
    inset-block: 64px 16px;
    inset-inline-end: 12px;
    z-index: 1;
    display: none;
    flex-direction: column;
    width: 208px;
    overflow-y: auto;
    overscroll-behavior: contain;
    opacity: 0.55;
    pointer-events: none;
    transition: opacity var(--motion-base) var(--ease-out);
  }

  /* Quiet beside the text until it is wanted. */
  .rl-outline:hover,
  .rl-outline:focus-within {
    opacity: 1;
  }

  /* Only where it fits beside the reading column (see NotesPage). */
  @container notes-stage (min-width: 980px) {
    .rl-outline {
      display: flex;
    }
  }

  h2 {
    margin: 0 0 6px;
    padding-inline: 10px;
    color: var(--color-faint);
    font-size: var(--text-label);
    font-weight: 600;
    letter-spacing: 0.02em;
    pointer-events: auto;
  }

  ol {
    margin: 0;
    padding: 0;
    list-style: none;
    pointer-events: auto;
  }

  li {
    padding-inline-start: calc(var(--depth) * 12px);
  }

  button {
    display: block;
    width: 100%;
    padding: 4px 10px;
    overflow: hidden;
    border: 0;
    border-radius: var(--radius-row);
    background: transparent;
    color: var(--color-muted);
    font: inherit;
    font-size: 12.5px;
    line-height: 18px;
    text-align: start;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: default;
    transition:
      background-color var(--motion-instant) var(--ease-smooth),
      color var(--motion-instant) var(--ease-smooth);
  }

  button:hover {
    background: var(--color-fill);
    color: var(--color-text);
  }

  button.active {
    position: relative;
    color: var(--color-text);
    font-weight: 600;
  }

  button.active::before {
    position: absolute;
    inset-block: 5px;
    inset-inline-start: 2px;
    width: 2px;
    border-radius: 1px;
    background: var(--color-accent);
    content: "";
  }

  button:focus-visible {
    outline: 2px solid var(--color-ring);
    outline-offset: -2px;
  }
</style>
