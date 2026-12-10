<script lang="ts">
  import type { BankFolder, BankNote } from "$domain/rightlane";
  import { bankNotes, fileName } from "$domain/rightlane";
  import Button from "$shared/ui/Button";
  import Icon from "$shared/ui/Icon";
  import {
    Calendar03Icon,
    Folder01Icon,
    Globe02Icon,
    InboxIcon,
    LibraryIcon,
    PencilEdit02Icon,
    Route01Icon,
    Search01Icon,
    SparklesIcon,
    UserIcon,
  } from "@hugeicons/core-free-icons";
  import { useRightLane } from "../../lib/context";
  import { ago } from "../../lib/time";
  import LaneChip from "../common/LaneChip.svelte";
  import Markdown from "../common/Markdown.svelte";

  let { focus = null }: { focus?: string | null } = $props();

  const { store, shell } = useRightLane();
  const id = $props.id();

  const folders: Array<{ id: BankFolder; name: string; about: string; icon: typeof InboxIcon }> = [
    { id: "inbox", name: "Inbox", about: "Caught thoughts, waiting to be sorted", icon: InboxIcon },
    { id: "sources", name: "Sources", about: "One note per page you marked up", icon: Globe02Icon },
    { id: "lanes", name: "Lanes", about: "Working notes and drafts", icon: Route01Icon },
    { id: "me", name: "Me", about: "Your Brief, as files", icon: UserIcon },
    { id: "plays", name: "Plays", about: "Questions you ask often", icon: SparklesIcon },
    { id: "daily", name: "Daily", about: "Start here and Shutdown notes", icon: Calendar03Icon },
  ];

  let folder: BankFolder = $state("inbox");
  let query = $state("");
  let picked: string | null = $state(null);
  let raw = $state(false);

  const notes = $derived(bankNotes(store.data, store.now()));
  const counts = $derived(
    Object.fromEntries(
      folders.map((item) => [item.id, notes.filter((note) => note.folder === item.id).length]),
    ),
  );
  const terms = $derived(query.toLowerCase().split(/\s+/u).filter(Boolean));
  const shown = $derived(
    terms.length
      ? notes.filter((note) => {
          const hay = `${note.title} ${note.body}`.toLowerCase();
          return terms.every((term) => hay.includes(term));
        })
      : notes.filter((note) => note.folder === folder),
  );
  const note = $derived(notes.find((item) => item.id === picked) ?? shown[0] ?? null);

  $effect(() => {
    if (!focus) return;
    const target = focus.startsWith("title:")
      ? notes.find((item) => item.title.toLowerCase() === focus.slice(6).toLowerCase())
      : notes.find((item) => item.id === focus);
    if (target) {
      folder = target.folder;
      picked = target.id;
      query = "";
    }
  });

  function openWiki(title: string) {
    const target = notes.find((item) => item.title.toLowerCase() === title.toLowerCase());
    if (target) {
      folder = target.folder;
      picked = target.id;
    } else shell.toast(`No note called “${title}” yet.`);
  }

  function path(item: BankNote) {
    const name = folders.find((entry) => entry.id === item.folder)?.name ?? "Inbox";
    return `~/Right Lane/${name}/${fileName(item.title)}.md`;
  }

  function preview(body: string) {
    return body
      .replace(/^---[\s\S]*?---\s*/u, "")
      .replace(/[#>*_`[\]]/gu, "")
      .replace(/\s+/gu, " ")
      .trim()
      .slice(0, 120);
  }
</script>

<div class="bank">
  <nav class="folders" aria-label="Bank folders">
    <h1><Icon icon={LibraryIcon} size={16} /> Bank</h1>
    <p class="private">
      Plain Markdown files in a folder on this Mac. Nothing here leaves it on its own.
    </p>
    <div class="search">
      <Icon icon={Search01Icon} size={14} />
      <label class="sr-only" for="{id}-search">Search the Bank</label>
      <input id="{id}-search" bind:value={query} placeholder="Search everything" />
    </div>
    <ul>
      {#each folders as item (item.id)}
        <li>
          <button
            type="button"
            class="folder"
            aria-current={!terms.length && folder === item.id ? "true" : undefined}
            onclick={() => {
              folder = item.id;
              picked = null;
              query = "";
            }}
          >
            <Icon icon={item.icon} size={15} />
            <span class="fname">{item.name}</span>
            <span class="count">{counts[item.id]}</span>
          </button>
        </li>
      {/each}
    </ul>
  </nav>

  <section class="list" aria-label="Notes">
    <header>
      {#if terms.length}
        <h2>{shown.length} found</h2>
      {:else}
        {@const current = folders.find((item) => item.id === folder)}
        <h2><Icon icon={Folder01Icon} size={14} /> {current?.name}</h2>
        <p>{current?.about}</p>
      {/if}
    </header>
    {#if shown.length === 0}
      <p class="none">{terms.length ? "Nothing matches." : "Empty for now."}</p>
    {/if}
    <ul>
      {#each shown as item (item.id)}
        <li>
          <button
            type="button"
            class="row"
            aria-current={note?.id === item.id ? "true" : undefined}
            onclick={() => (picked = item.id)}
          >
            <span class="title">{item.title}</span>
            <span class="snippet">{preview(item.body)}</span>
            <span class="meta">{ago(item.at, store.now())}</span>
          </button>
        </li>
      {/each}
    </ul>
  </section>

  <article class="reader">
    {#if note}
      <header>
        <div class="crumbs">
          {#if note.lane && store.laneOf(note.lane)}
            <LaneChip lane={store.laneOf(note.lane)!} />
          {/if}
          <span class="file">{path(note)}</span>
        </div>
        <div class="actions">
          {#if note.source}
            <Button onclick={() => note.source && shell.openUrl(note.source.url)}>
              <Icon icon={Globe02Icon} size={14} /> Open page
            </Button>
          {/if}
          {#if note.folder === "lanes" || note.folder === "inbox"}
            <Button onclick={() => shell.openView("desk", note.id)}>
              <Icon icon={PencilEdit02Icon} size={14} /> Write in Desk
            </Button>
          {/if}
          <Button variant="ghost" onclick={() => (raw = !raw)}
            >{raw ? "Formatted" : "As a file"}</Button
          >
        </div>
      </header>
      {#if raw}
        <pre class="raw">{note.body}</pre>
      {:else}
        <div class="body">
          {#if !note.body.trimStart().startsWith("#")}<h1>{note.title}</h1>{/if}
          <Markdown text={note.body} onwiki={openWiki} />
        </div>
      {/if}
    {:else}
      <p class="none">Pick a note.</p>
    {/if}
  </article>
</div>

<style>
  .bank {
    display: grid;
    grid-template-columns: 200px minmax(220px, 300px) minmax(0, 1fr);
    height: 100%;
    min-height: 0;
  }

  .folders,
  .list {
    display: flex;
    flex-direction: column;
    min-height: 0;
    border-inline-end: 1px solid var(--color-border);
  }

  .folders {
    gap: 10px;
    padding: 18px 10px;
  }

  h1 {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0 6px;
    font-size: var(--text-object-title);
    font-weight: 650;
  }

  .private {
    margin: 0 6px;
    color: var(--color-muted);
    font-size: var(--text-caption);
    line-height: 1.45;
  }

  .search {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 10px;
    border-radius: var(--radius-control-compact);
    background: var(--color-field);
    box-shadow: var(--shadow-field);
    color: var(--color-muted);
  }

  .search:focus-within {
    box-shadow: var(--shadow-field-focus);
  }

  .search input {
    flex: 1;
    min-width: 0;
    height: 30px;
    border: 0;
    outline: 0;
    background: none;
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-body);
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: 1px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .folder {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 30px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--radius-row);
    background: none;
    color: var(--color-label-secondary);
    font: inherit;
    font-size: var(--text-body);
    cursor: pointer;
  }

  .folder:hover {
    background: var(--row-hover);
  }

  .folder[aria-current="true"] {
    background: var(--row-active);
    color: var(--color-text);
  }

  .fname {
    flex: 1;
    text-align: start;
  }

  .count {
    color: var(--color-faint);
    font-size: var(--text-caption);
  }

  .list {
    overflow-y: auto;
    padding: 18px 8px;
  }

  .list header {
    padding: 0 8px 10px;
  }

  h2 {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    font-size: var(--text-page-title);
    font-weight: 600;
  }

  .list header p {
    margin: 2px 0 0;
    color: var(--color-muted);
    font-size: var(--text-caption);
  }

  .row {
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 100%;
    padding: 8px 10px;
    border: 0;
    border-radius: var(--radius-row);
    background: none;
    color: var(--color-text);
    font: inherit;
    text-align: start;
    cursor: pointer;
  }

  .row:hover {
    background: var(--row-hover);
  }

  .row[aria-current="true"] {
    background: var(--row-active);
  }

  .title {
    font-size: var(--text-body);
    font-weight: 600;
  }

  .snippet {
    display: -webkit-box;
    overflow: hidden;
    color: var(--color-label-secondary);
    font-size: var(--text-label);
    line-height: 1.4;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
  }

  .meta {
    color: var(--color-faint);
    font-size: var(--text-caption);
  }

  .none {
    padding: 0 10px;
    color: var(--color-muted);
    font-size: var(--text-label);
  }

  .reader {
    min-width: 0;
    overflow-y: auto;
    padding: 18px 28px 40px;
  }

  .reader header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-block-end: 18px;
  }

  .crumbs {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  .file {
    overflow: hidden;
    color: var(--color-muted);
    font-family: var(--font-mono);
    font-size: 11px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .body {
    max-width: 680px;
    font-size: var(--text-reading);
    line-height: 1.6;
  }

  .body h1 {
    margin: 0 0 12px;
    font-size: var(--text-title);
  }

  .raw {
    max-width: 680px;
    margin: 0;
    padding: 14px;
    border-radius: var(--radius-row);
    background: var(--color-fill);
    font-family: var(--font-mono);
    font-size: 12px;
    line-height: 1.55;
    white-space: pre-wrap;
  }
</style>
