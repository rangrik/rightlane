<script lang="ts">
  import { onMount, tick, untrack } from "svelte";
  import Icon from "$shared/ui/Icon";
  import {
    Cancel01Icon,
    CheckListIcon,
    Copy01Icon,
    Delete02Icon,
    Note01Icon,
    PencilEdit02Icon,
    Comment01Icon,
    LinkSquare02Icon,
  } from "@hugeicons/core-free-icons";
  import * as m from "$shared/i18n/messages";
  import { events } from "$shared/ipc/native-events";
  import { isComposing } from "$shared/lib/keyboard";
  import { tabs } from "$domain/tabs";
  import { noteSession } from "$domain/notes";
  import { taskSession } from "$domain/resources";
  import * as tools from "$session/tools.svelte";
  import { CommentsStore, type Titles } from "../lib/comments-store.svelte";
  import { displayTitle, taskDescription, taskTitle, type Comment } from "../lib/format";
  import { tabProvider } from "../lib/page-source";
  import { drafts } from "../lib/drafts";
  import { SvelteMap, SvelteSet } from "svelte/reactivity";

  let { profile }: { profile: string } = $props();

  /** Note titles are part of the files, not the interface, so they stay put
   *  whatever language the interface is in; matching relies on them. */
  const TITLES: Titles = {
    comments: "Comments on ",
    notes: "Notes from ",
    highlights: "Highlights from ",
  };
  const TASK_GROUP = "Follow up: ";

  const tab = $derived(tabs.activeTab());
  const provider = $derived(tabProvider(tab));
  const source = $derived(provider.source());

  let store = $state<CommentsStore | null>(null);
  $effect(() => {
    const next = source;
    const owner = profile;
    untrack(() => {
      if (!next) {
        store = null;
        return;
      }
      if (store && store.profile === owner && store.source.key === next.key) return;
      const created = new CommentsStore(owner, next, TITLES);
      store = created;
      quote = "";
      live = null;
      unreadable = false;
      selecting = false;
      chosen.clear();
      void created.load();
      firstRead = takeSelection(false);
    });
  });

  let draft = $state("");
  $effect(() => {
    const key = source?.key;
    untrack(() => (draft = key ? (drafts.get(key) ?? "") : ""));
  });
  $effect(() => {
    const key = source?.key;
    const text = draft;
    untrack(() => {
      if (key) drafts.set(key, text);
    });
  });

  /** The passage attached to the draft. Frozen once attached: a later
   *  selection replaces it only when asked. */
  let quote = $state("");
  /** A different selection on the page, offered but not attached. */
  let live = $state<string | null>(null);
  let unreadable = $state(false);
  let saving = $state(false);
  let field = $state<HTMLTextAreaElement | null>(null);
  /** macOS drops the page's selection when focus leaves it, so every read
   *  has to finish before the composer takes focus. */
  let firstRead: Promise<void> = Promise.resolve();

  async function takeSelection(replace: boolean) {
    const reading = provider;
    const text = await reading.readSelection();
    if (reading !== provider) return;
    unreadable = text === null && !!source && replace && !quote;
    if (!text) return;
    if (!quote || replace) {
      quote = text;
      live = null;
    } else if (text !== quote) live = text;
  }

  async function peekSelection() {
    const reading = provider;
    const text = await reading.readSelection();
    if (reading !== provider) return;
    if (!text) return;
    if (!quote) quote = text;
    else live = text === quote ? null : text;
  }

  onMount(() => {
    let stop: (() => void) | undefined;
    let disposed = false;
    void events.uiCommand
      .listen(({ payload }) => {
        if (payload !== "tool.comments") return;
        void takeSelection(true).then(() => field?.focus());
      })
      .then((unlisten) => {
        if (disposed) unlisten();
        else stop = unlisten;
      });
    void tick()
      .then(() => firstRead)
      .then(() => field?.focus());
    return () => {
      disposed = true;
      stop?.();
    };
  });

  // Notices

  type Notice = {
    at: number;
    text: string;
    action?: { label: string; run: () => void };
    undo?: () => void;
  };
  let notice = $state<Notice | null>(null);
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;
  function show(next: Omit<Notice, "at">) {
    clearTimeout(noticeTimer);
    notice = { ...next, at: Date.now() };
    noticeTimer = setTimeout(() => (notice = null), 6000);
  }
  function holdNotice(held: boolean) {
    clearTimeout(noticeTimer);
    if (!held) noticeTimer = setTimeout(() => (notice = null), 3000);
  }

  function openNote(id: string) {
    void noteSession(profile, "sidebar")?.requestOpen(id);
    tools.open("notes");
  }

  // Composer

  const canSend = $derived(!!store && !saving && (draft.trim().length > 0 || quote.length > 0));
  // A passage alone is worth keeping: the thought can come later.
  const canSave = $derived(canSend);

  function clearComposer() {
    draft = "";
    quote = "";
    live = null;
    unreadable = false;
  }

  async function save() {
    const current = store;
    if (!current || !canSave) return;
    saving = true;
    const ok = await current.add(quote, draft);
    saving = false;
    if (ok) clearComposer();
    else show({ text: m.comments_save_failed() });
  }

  async function sendToNote() {
    const current = store;
    if (!current || !canSend) return;
    saving = true;
    const id = await current.addToHighlights({ quote, body: draft.trim(), at: "" });
    saving = false;
    if (!id) return show({ text: m.comments_save_failed() });
    clearComposer();
    show({
      text: m.comments_note_added(),
      action: { label: m.comments_open_note(), run: () => openNote(id) },
    });
  }

  async function createTask(items: Comment[], title: string): Promise<boolean> {
    const current = store;
    if (!current || !title.trim()) return false;
    const id = await taskSession(profile, "comments").create({
      title,
      list: null,
      inbox: true,
      context:
        current.source.kind === "page"
          ? { url: current.source.key, title: displayTitle(current.source) }
          : null,
      description: taskDescription(items, (count) => m.comments_task_more({ count })),
    });
    if (!id) return false;
    show({
      text: m.comments_task_added(),
      action: { label: m.comments_open_task(), run: () => tools.open("tasks") },
    });
    return true;
  }

  async function sendToTask() {
    if (!canSend) return;
    saving = true;
    const item: Comment = { quote, body: draft.trim(), at: "" };
    const ok = await createTask([item], taskTitle(item));
    saving = false;
    if (ok) clearComposer();
    else show({ text: m.comments_save_failed() });
  }

  function composerKey(event: KeyboardEvent) {
    if (isComposing(event)) return;
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      if (event.altKey) void sendToNote();
      else if (event.shiftKey) void sendToTask();
      else void save();
    } else if (event.key === "Escape" && (draft || quote)) {
      event.preventDefault();
      event.stopPropagation();
      field?.blur();
    }
  }

  // The list

  /** A note's timestamp as people read it: the time today, the day this
   *  year, the date before. The file keeps its own exact form. */
  function when(at: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}):(\d{2}))?$/u.exec(at);
    if (!match) return at;
    const [, y, mo, d, h, mi] = match.map(Number);
    const date = new Date(y!, mo! - 1, d, h ?? 0, mi ?? 0);
    const today = new Date();
    if (date.toDateString() === today.toDateString() && match[4])
      return new Intl.DateTimeFormat(undefined, { timeStyle: "short" }).format(date);
    if (date.getFullYear() === today.getFullYear())
      return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(date);
    return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
  }

  const newestFirst = $derived(store ? [...store.comments].reverse() : []);
  let editing = $state<Comment | null>(null);
  let editText = $state("");
  let gone = $state<Comment | null>(null);
  const converted = new SvelteMap<Comment, "note" | "task">();

  async function jump(comment: Comment) {
    if (!comment.quote) return;
    const found = await provider.reveal(comment.quote);
    gone = found ? null : comment;
  }

  async function finishEdit() {
    const current = store;
    const target = editing;
    if (!current || !target) return;
    if (!editText.trim()) return;
    const ok = await current.edit(target, editText);
    if (ok) editing = null;
    else show({ text: m.comments_save_failed() });
  }

  async function remove(comment: Comment) {
    const current = store;
    if (!current) return;
    const index = current.comments.findIndex((item) => item === comment);
    if (!(await current.remove(comment))) return show({ text: m.comments_save_failed() });
    show({ text: m.comments_deleted(), undo: () => void current.restore(comment, index) });
  }

  function copy(comment: Comment) {
    const text = [comment.quote ? `“${comment.quote}”` : "", comment.body]
      .filter(Boolean)
      .join("\n\n");
    void navigator.clipboard.writeText(text).then(() => show({ text: m.assist_copied() }));
  }

  // Choosing several

  let selecting = $state(false);
  const chosen = new SvelteSet<Comment>();
  function toggle(comment: Comment) {
    if (chosen.has(comment)) chosen.delete(comment);
    else chosen.add(comment);
    selecting = chosen.size > 0 || selecting;
  }
  function chooseAll() {
    for (const comment of store?.comments ?? []) chosen.add(comment);
  }
  let list = $state<HTMLElement | null>(null);
  function startSelecting() {
    selecting = true;
    // The Select button leaves with the mode, so focus moves to the list,
    // where Escape and ⌘A are heard.
    void tick().then(() => list?.focus());
  }
  function endSelecting() {
    selecting = false;
    chosen.clear();
  }
  /** The chosen comments in the order they were written. */
  const chosenInOrder = () => (store?.comments ?? []).filter((comment) => chosen.has(comment));

  function mark(items: Comment[], kind: "note" | "task") {
    for (const item of items) converted.set(item, kind);
  }

  async function makeNote(items: Comment[]) {
    const current = store;
    if (!current || !items.length) return;
    const id = await current.makeNote(items);
    if (!id) return show({ text: m.comments_convert_failed() });
    mark(items, "note");
    endSelecting();
    show({
      text: m.comments_note_created(),
      action: { label: m.comments_open_note(), run: () => openNote(id) },
    });
  }

  async function makeTask(items: Comment[]) {
    const current = store;
    if (!current || !items.length) return;
    const [first] = items;
    const title =
      items.length === 1 && first
        ? taskTitle(first)
        : `${TASK_GROUP}${displayTitle(current.source)}`.slice(0, 256);
    if (!(await createTask(items, title))) return show({ text: m.comments_convert_failed() });
    mark(items, "task");
    endSelecting();
  }

  function listKey(event: KeyboardEvent) {
    if (!selecting) return;
    if (event.key === "Escape") {
      event.preventDefault();
      endSelecting();
    } else if (event.key === "a" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      chooseAll();
    }
  }

  function cardClick(event: MouseEvent, comment: Comment) {
    if (selecting || event.metaKey || event.ctrlKey || event.shiftKey) {
      event.preventDefault();
      toggle(comment);
    }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="comments" onkeydown={listKey} onpointerenter={() => void peekSelection()}>
  {#if !source}
    <div class="comments-empty">
      <span><Icon icon={Comment01Icon} size={26} /></span>
      <h3>{m.comments_not_page()}</h3>
      <p>{m.comments_not_page_help()}</p>
    </div>
  {:else}
    <div class="comments-bar">
      <span class="comments-host" title={source.key}>{displayTitle(source)}</span>
      {#if store && store.comments.length > 0}
        {#if selecting}
          {@const all = chosen.size === store.comments.length}
          <button
            type="button"
            class="comments-text-button"
            onclick={() => (all ? chosen.clear() : chooseAll())}
            >{all ? m.comments_deselect_all() : m.comments_select_all()}</button
          >
        {:else}
          <button type="button" class="comments-text-button" onclick={startSelecting}
            >{m.comments_select()}</button
          >
        {/if}
      {/if}
      {#if store?.noteId}
        <button
          type="button"
          class="comments-icon-button"
          aria-label={m.comments_open_comments_note()}
          title={m.comments_open_comments_note()}
          onclick={() => store?.noteId && openNote(store.noteId)}
          ><Icon icon={LinkSquare02Icon} size={14} /></button
        >
      {/if}
    </div>

    <div class="comments-list" role="list" tabindex="-1" bind:this={list}>
      {#if store?.state === "failed"}
        <p class="comments-status" role="alert">{m.comments_unavailable()}</p>
      {:else if store?.state === "ready" && newestFirst.length === 0}
        <div class="comments-empty">
          <span><Icon icon={Comment01Icon} size={26} /></span>
          <h3>{m.comments_empty()}</h3>
          <p>{m.comments_empty_body()}</p>
        </div>
      {/if}
      {#each newestFirst as comment (comment)}
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
        <article
          class="comment"
          role="listitem"
          data-chosen={chosen.has(comment) || undefined}
          data-selecting={selecting || undefined}
          onclick={(event) => cardClick(event, comment)}
        >
          {#if selecting}
            <input
              type="checkbox"
              class="comment-check"
              aria-label={taskTitle(comment)}
              checked={chosen.has(comment)}
              onclick={(event) => event.stopPropagation()}
              onchange={() => toggle(comment)}
            />
          {/if}
          {#if comment.quote}
            <button
              type="button"
              class="comment-quote"
              data-gone={gone === comment || undefined}
              title={m.comments_jump()}
              disabled={selecting}
              onclick={() => void jump(comment)}>{comment.quote}</button
            >
            {#if gone === comment}<p class="comment-gone">{m.comments_gone()}</p>{/if}
          {/if}
          {#if editing === comment}
            <!-- svelte-ignore a11y_autofocus -->
            <textarea
              class="comment-edit"
              rows="3"
              autofocus
              bind:value={editText}
              onkeydown={(event) => {
                if (isComposing(event)) return;
                if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                  event.preventDefault();
                  void finishEdit();
                } else if (event.key === "Escape") {
                  event.preventDefault();
                  event.stopPropagation();
                  editing = null;
                }
              }}></textarea>
            <div class="comment-edit-actions">
              <button type="button" class="comments-text-button" onclick={() => (editing = null)}
                >{m.comments_cancel()}</button
              >
              <button
                type="button"
                class="comments-primary"
                disabled={!editText.trim()}
                onclick={() => void finishEdit()}>{m.comments_save()}</button
              >
            </div>
          {:else if comment.body}
            <p class="comment-body">{comment.body}</p>
          {/if}
          <footer class="comment-foot">
            <span class="comment-time" title={comment.at}>{when(comment.at)}</span>
            {#if converted.get(comment)}<span class="comment-mark"
                >{converted.get(comment) === "note"
                  ? m.comments_in_note()
                  : m.comments_in_task()}</span
              >{/if}
            {#if !selecting && editing !== comment}
              <span class="comment-actions">
                <button
                  type="button"
                  aria-label={m.comments_make_note()}
                  title={m.comments_make_note()}
                  disabled={converted.get(comment) === "note"}
                  onclick={() => void makeNote([comment])}
                  ><Icon icon={Note01Icon} size={13} /></button
                >
                <button
                  type="button"
                  aria-label={m.comments_make_task()}
                  title={m.comments_make_task()}
                  disabled={converted.get(comment) === "task"}
                  onclick={() => void makeTask([comment])}
                  ><Icon icon={CheckListIcon} size={13} /></button
                >
                <button
                  type="button"
                  aria-label={m.comments_edit()}
                  title={m.comments_edit()}
                  onclick={() => {
                    editText = comment.body;
                    editing = comment;
                  }}><Icon icon={PencilEdit02Icon} size={13} /></button
                >
                <button
                  type="button"
                  aria-label={m.comments_copy()}
                  title={m.comments_copy()}
                  onclick={() => copy(comment)}><Icon icon={Copy01Icon} size={13} /></button
                >
                <button
                  type="button"
                  aria-label={m.comments_delete()}
                  title={m.comments_delete()}
                  onclick={() => void remove(comment)}
                  ><Icon icon={Delete02Icon} size={13} /></button
                >
              </span>
            {/if}
          </footer>
        </article>
      {/each}
    </div>

    <div class="comments-foot">
      {#if notice}
        {#key notice.at}
          <div
            class="comments-notice"
            role="status"
            onpointerenter={() => holdNotice(true)}
            onpointerleave={() => holdNotice(false)}
          >
            <span>{notice.text}</span>
            {#if notice.action}{@const action = notice.action}<button
                type="button"
                class="notice-action"
                onclick={() => {
                  const run = action.run;
                  notice = null;
                  run();
                }}>{action.label}</button
              >{/if}
            {#if notice.undo}{@const undo = notice.undo}<button
                type="button"
                class="notice-action"
                onclick={() => {
                  const run = undo;
                  notice = null;
                  run();
                }}>{m.note_undo()}</button
              >{/if}
            <button
              type="button"
              class="comments-icon-button"
              aria-label={m.comments_dismiss()}
              onclick={() => (notice = null)}><Icon icon={Cancel01Icon} size={12} /></button
            >
          </div>
        {/key}
      {/if}

      {#if selecting}
        <div
          class="comments-selection"
          role="toolbar"
          aria-label={m.comments_selected_count({ count: chosen.size })}
        >
          <span>{m.comments_selected_count({ count: chosen.size })}</span>
          <button
            type="button"
            class="selection-action"
            disabled={chosen.size === 0}
            onclick={() => void makeNote(chosenInOrder())}
            ><Icon icon={Note01Icon} size={13} />{m.comments_make_note()}</button
          >
          <button
            type="button"
            class="selection-action"
            disabled={chosen.size === 0}
            onclick={() => void makeTask(chosenInOrder())}
            ><Icon icon={CheckListIcon} size={13} />{m.comments_make_task()}</button
          >
          <button type="button" class="comments-primary" onclick={endSelecting}
            >{m.comments_select_done()}</button
          >
        </div>
      {:else}
        <div class="comments-composer">
          {#if quote}
            <div class="composer-quote">
              <span title={quote}>{quote}</span>
              <button
                type="button"
                class="comments-icon-button"
                aria-label={m.comments_detach()}
                title={m.comments_detach()}
                onclick={() => {
                  quote = "";
                  field?.focus();
                }}><Icon icon={Cancel01Icon} size={11} /></button
              >
            </div>
          {/if}
          {#if live}
            <button
              type="button"
              class="composer-live"
              title={live}
              onclick={() => {
                quote = live ?? quote;
                live = null;
                field?.focus();
              }}>{m.comments_use_selection()}</button
            >
          {/if}
          {#if unreadable}<p class="composer-help">{m.comments_selection_unreadable()}</p>{/if}
          <textarea
            bind:this={field}
            bind:value={draft}
            rows="3"
            maxlength={8000}
            placeholder={quote ? m.comments_placeholder_quote() : m.comments_placeholder()}
            aria-label={m.comments_placeholder()}
            onfocus={() => void peekSelection()}
            onkeydown={composerKey}></textarea>
          <div class="composer-actions">
            <button
              type="button"
              class="selection-action"
              aria-label={m.comments_add_note()}
              title={`${m.comments_add_note()}  ⌥⌘↩`}
              disabled={!canSend}
              onclick={() => void sendToNote()}
              ><Icon icon={Note01Icon} size={13} />{m.comments_note_short()}</button
            >
            <button
              type="button"
              class="selection-action"
              aria-label={m.comments_add_task()}
              title={`${m.comments_add_task()}  ⇧⌘↩`}
              disabled={!canSend}
              onclick={() => void sendToTask()}
              ><Icon icon={CheckListIcon} size={13} />{m.comments_task_short()}</button
            >
            <span class="composer-keys" aria-hidden="true">⌘↩</span>
            <button
              type="button"
              class="comments-primary"
              title="⌘↩"
              disabled={!canSave}
              onclick={() => void save()}>{m.comments_save()}</button
            >
          </div>
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .comments {
    position: relative;
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    color: var(--color-text);
    font-size: var(--text-body);
  }

  .comments-bar {
    display: flex;
    min-height: 26px;
    align-items: center;
    gap: 6px;
    padding: 0 12px 6px 18px;
  }

  .comments-host {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    color: var(--color-label-secondary);
    font-size: var(--text-label);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .comments-list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 2px 10px 12px;
  }

  .comments-list:focus {
    outline: none;
  }

  .comments-empty {
    display: grid;
    justify-items: center;
    gap: 6px;
    padding: 40px 24px;
    text-align: center;
    color: var(--color-label-secondary);
  }

  .comments-empty h3 {
    margin: 4px 0 0;
    color: var(--color-text);
    font-size: var(--text-body);
    font-weight: 550;
  }

  .comments-empty p,
  .comments-status {
    margin: 0;
    font-size: var(--text-label);
    line-height: 1.45;
  }

  .comments-status {
    padding: 16px 8px;
    color: var(--color-label-secondary);
  }

  .comment {
    position: relative;
    display: grid;
    gap: 6px;
    margin-block-end: 8px;
    padding: 10px 12px 8px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-card);
    background: var(--color-card);
  }

  .comment[data-selecting] {
    padding-inline-end: 36px;
    cursor: pointer;
  }

  .comment[data-chosen] {
    border-color: var(--color-border-strong);
    background: var(--color-accent-soft);
  }

  .comment-check {
    width: 15px;
    height: 15px;
    accent-color: var(--color-accent);
    position: absolute;
    inset-block-start: 10px;
    inset-inline-end: 10px;
    margin: 0;
  }

  .comment-quote {
    display: -webkit-box;
    overflow: hidden;
    padding: 0 0 0 9px;
    border: 0;
    border-inline-start: 2px solid var(--color-accent);
    background: none;
    color: var(--color-label-secondary);
    font: inherit;
    font-size: var(--text-label);
    line-height: 1.4;
    text-align: start;
    white-space: pre-wrap;
    cursor: pointer;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
  }

  .comment-quote:hover:not(:disabled) {
    color: var(--color-text);
  }

  .comment-quote[data-gone] {
    opacity: 0.55;
  }

  .comment-gone {
    margin: 0;
    color: var(--color-label-secondary);
    font-size: var(--text-caption);
  }

  .comment-body {
    margin: 0;
    line-height: 1.45;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    user-select: text;
  }

  .comment-foot {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 22px;
    color: var(--color-label-secondary);
    font-size: var(--text-caption);
  }

  .comment-time {
    flex: 1;
    font-variant-numeric: tabular-nums;
  }

  .comment-mark {
    padding: 1px 6px;
    border-radius: var(--radius-capsule);
    background: var(--color-fill);
  }

  .comment-actions {
    display: flex;
    gap: 2px;
    opacity: 0;
    transition: opacity var(--motion-fast) var(--ease-out);
  }

  .comment:hover .comment-actions,
  .comment:focus-within .comment-actions {
    opacity: 1;
  }

  .comment-actions button,
  .comments-icon-button {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-control-compact);
    background: none;
    color: var(--color-label-secondary);
    cursor: pointer;
  }

  .comments-icon-button:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .comment-actions button:last-child {
    margin-inline-start: 6px;
  }

  .comment-actions button:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .comment-actions button:enabled:hover,
  .comments-icon-button:enabled:hover {
    background: var(--color-fill-hover);
    color: var(--color-text);
  }

  .comment-edit,
  .comments-composer textarea {
    box-sizing: border-box;
    width: 100%;
    padding: 8px 10px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-field);
    background: var(--color-field);
    color: var(--color-text);
    font: inherit;
    line-height: 1.45;
    resize: none;
  }

  .comment-edit:focus,
  .comments-composer textarea:focus {
    outline: none;
    border-color: var(--color-field-ring);
  }

  .comments-foot {
    position: relative;
  }

  .composer-keys {
    flex: 1;
    color: var(--color-label-secondary);
    font-size: var(--text-caption);
    text-align: end;
  }

  .comment-edit-actions,
  .composer-actions {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 4px;
  }

  .comments-text-button {
    padding: 3px 8px;
    border: 0;
    border-radius: var(--radius-control-compact);
    background: none;
    color: var(--color-label-secondary);
    font: inherit;
    font-size: var(--text-label);
    cursor: pointer;
  }

  .comments-text-button:hover {
    background: var(--color-fill-hover);
    color: var(--color-text);
  }

  .comments-primary {
    padding: 4px 12px;
    border: 0;
    border-radius: var(--radius-capsule);
    background: var(--color-accent);
    color: var(--color-on-accent);
    font: inherit;
    font-size: var(--text-label);
    font-weight: 550;
    cursor: pointer;
  }

  .comments-primary:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .comments-primary:enabled:hover {
    background: var(--color-accent-hover);
  }

  .comments-composer {
    display: grid;
    gap: 6px;
    padding: 8px 10px 10px;
    border-block-start: 1px solid var(--color-border);
  }

  .composer-quote {
    display: flex;
    align-items: flex-start;
    gap: 6px;
    padding: 0 0 0 9px;
    border-inline-start: 2px solid var(--color-accent);
    color: var(--color-label-secondary);
    font-size: var(--text-label);
  }

  .composer-quote span {
    display: -webkit-box;
    flex: 1;
    overflow: hidden;
    line-height: 1.4;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }

  .composer-live {
    display: inline-flex;
    align-items: center;
    justify-self: start;
    gap: 5px;
    padding: 3px 9px;
    border: 1px dashed var(--color-border-strong);
    border-radius: var(--radius-capsule);
    background: none;
    color: var(--color-label-secondary);
    font: inherit;
    font-size: var(--text-label);
    cursor: pointer;
  }

  .composer-live:hover {
    color: var(--color-text);
  }

  .composer-help {
    margin: 0;
    color: var(--color-label-secondary);
    font-size: var(--text-caption);
    line-height: 1.4;
  }

  .comments-selection {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 8px 10px;
    border-block-start: 1px solid var(--color-border);
    font-size: var(--text-label);
  }

  .comments-selection span {
    flex: 1;
    color: var(--color-label-secondary);
  }

  .selection-action {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px 8px;
    border: 0;
    border-radius: var(--radius-control-compact);
    background: none;
    color: var(--color-text);
    font: inherit;
    cursor: pointer;
  }

  .selection-action:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .selection-action:enabled:hover {
    background: var(--color-fill-hover);
  }

  .comments-notice {
    position: absolute;
    inset-block-end: calc(100% + 8px);
    inset-inline: 10px;
    z-index: 5;
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px 4px 4px 12px;
    border-radius: var(--radius-control);
    background: var(--color-float);
    box-shadow: var(--shadow-float);
    font-size: var(--text-label);
  }

  .comments-notice span {
    flex: 1;
  }

  .notice-action {
    padding: 3px 8px;
    border: 0;
    border-radius: var(--radius-control-compact);
    background: none;
    color: var(--color-accent);
    font: inherit;
    font-weight: 550;
    cursor: pointer;
  }

  .notice-action:hover {
    background: var(--color-fill-hover);
  }
</style>
