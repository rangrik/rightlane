<script lang="ts">
  import type { BriefEntry, BriefSection } from "$domain/rightlane";
  import Button from "$shared/ui/Button";
  import Icon from "$shared/ui/Icon";
  import IconButton from "$shared/ui/IconButton";
  import { Add01Icon, Copy01Icon, Delete02Icon, UserIcon } from "@hugeicons/core-free-icons";
  import { tick } from "svelte";
  import { useRightLane } from "../../lib/context";
  import { ago } from "../../lib/time";

  let { focus = null }: { focus?: string | null } = $props();

  const { store, shell } = useRightLane();

  const sections: Array<{ id: BriefSection; name: string; about: string; add: string }> = [
    {
      id: "about",
      name: "About me",
      about: "Sent with every question.",
      add: "Something about how you work",
    },
    {
      id: "people",
      name: "People",
      about: "Who's who, so you never explain twice.",
      add: "Name, role, what they care about",
    },
    {
      id: "projects",
      name: "Projects",
      about: "What each line of work is for.",
      add: "Project and what it's for",
    },
    {
      id: "glossary",
      name: "Words we use",
      about: "Your terms and acronyms.",
      add: "Term: what it means here",
    },
    {
      id: "decisions",
      name: "Decisions log",
      about: "What was settled, and where.",
      add: "What was decided",
    },
  ];

  let editing: string | null = $state(null);
  let draft = $state("");
  let adding: BriefSection | null = $state(null);
  let fresh = $state("");
  let lit: string | null = $state(null);

  $effect(() => {
    if (!focus) return;
    lit = focus;
    void tick().then(() =>
      document
        .querySelector(`[data-entry="${CSS.escape(focus)}"]`)
        ?.scrollIntoView({ block: "center" }),
    );
    const timer = setTimeout(() => (lit = null), 2400);
    return () => clearTimeout(timer);
  });

  function entries(section: BriefSection) {
    return store.data.brief.filter((entry) => entry.section === section);
  }

  function edit(entry: BriefEntry) {
    editing = entry.id;
    draft = entry.text;
  }

  function saveEdit() {
    if (editing && draft.trim()) store.editBrief(editing, draft.trim());
    editing = null;
  }

  function add(section: BriefSection) {
    if (fresh.trim()) store.addBrief(section, fresh);
    fresh = "";
    adding = null;
  }

  function remove(entry: BriefEntry) {
    store.removeBrief(entry.id);
    shell.toast("Removed from your Brief.", () => {
      store.data.brief.push(entry);
    });
  }

  function markdown() {
    return sections
      .map((section) => {
        const lines = entries(section.id).map((entry) => `- ${entry.text}`);
        return lines.length ? `## ${section.name}\n${lines.join("\n")}` : "";
      })
      .filter(Boolean)
      .join("\n\n");
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(`# About me and my work\n\n${markdown()}\n`);
      shell.toast("Brief copied. Paste it into a Claude Project or ChatGPT's custom instructions.");
    } catch {
      shell.toast("Couldn't copy here.");
    }
  }

  function keydown(event: KeyboardEvent, done: () => void, cancel: () => void) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      done();
    } else if (event.key === "Escape") {
      event.stopPropagation();
      cancel();
    }
  }
</script>

<div class="brief">
  <header class="top">
    <div>
      <h1><Icon icon={UserIcon} size={18} /> Brief</h1>
      <p>
        What Claude and ChatGPT should know about you and your work. The parts that fit ride along
        with each question, so you never explain yourself twice.
      </p>
    </div>
    <Button onclick={copy}><Icon icon={Copy01Icon} size={14} /> Copy Brief</Button>
  </header>

  {#each sections as section (section.id)}
    <section>
      <header>
        <h2>{section.name}</h2>
        <span>{section.about}</span>
      </header>
      <ul>
        {#each entries(section.id) as entry (entry.id)}
          <li data-entry={entry.id} class:lit={lit === entry.id}>
            {#if editing === entry.id}
              <!-- svelte-ignore a11y_autofocus -->
              <input
                class="edit"
                bind:value={draft}
                autofocus
                aria-label="Edit entry"
                onblur={saveEdit}
                onkeydown={(event) => keydown(event, saveEdit, () => (editing = null))}
              />
            {:else}
              <button type="button" class="text" onclick={() => edit(entry)}>{entry.text}</button>
              {#if entry.from || section.id === "decisions"}
                <span class="from"
                  >{entry.from ? `from ${entry.from}, ` : ""}{ago(entry.at, store.now())}</span
                >
              {/if}
              <span class="tools">
                <IconButton
                  icon={Delete02Icon}
                  size={13}
                  buttonSize={22}
                  label="Remove"
                  onclick={() => remove(entry)}
                />
              </span>
            {/if}
          </li>
        {/each}
        <li class="add">
          {#if adding === section.id}
            <!-- svelte-ignore a11y_autofocus -->
            <input
              class="edit"
              bind:value={fresh}
              autofocus
              placeholder={section.add}
              aria-label={`Add to ${section.name}`}
              onblur={() => add(section.id)}
              onkeydown={(event) =>
                keydown(
                  event,
                  () => add(section.id),
                  () => (adding = null),
                )}
            />
          {:else}
            <button type="button" class="new" onclick={() => (adding = section.id)}
              ><Icon icon={Add01Icon} size={13} /> Add</button
            >
          {/if}
        </li>
      </ul>
    </section>
  {/each}
</div>

<style>
  .brief {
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
    margin-block-end: 18px;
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
    max-width: 520px;
    margin: 6px 0 0;
    color: var(--color-label-secondary);
    font-size: var(--text-body);
    line-height: 1.5;
  }

  section {
    margin-block-start: 22px;
  }

  section header {
    display: flex;
    align-items: baseline;
    gap: 10px;
    margin-block-end: 6px;
  }

  h2 {
    margin: 0;
    font-size: var(--text-page-title);
    font-weight: 600;
  }

  section header span {
    color: var(--color-muted);
    font-size: var(--text-caption);
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 32px;
    padding: 0 6px 0 10px;
    border-radius: var(--radius-row);
    background: var(--color-fill);
    transition: box-shadow var(--motion-base) var(--ease-smooth);
  }

  li.lit {
    box-shadow: inset 0 0 0 1.5px var(--color-soft-mint-edge);
  }

  li.add {
    background: none;
  }

  .text {
    flex: 1;
    padding: 6px 0;
    border: 0;
    background: none;
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-body);
    line-height: 1.45;
    text-align: start;
    cursor: text;
  }

  .from {
    flex: none;
    color: var(--color-faint);
    font-size: var(--text-caption);
  }

  .tools {
    opacity: 0;
  }

  li:hover .tools,
  li:focus-within .tools {
    opacity: 1;
  }

  .edit {
    flex: 1;
    min-width: 0;
    height: 30px;
    padding: 0;
    border: 0;
    outline: 0;
    background: none;
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-body);
  }

  .new {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-muted);
    font: inherit;
    font-size: var(--text-label);
    cursor: pointer;
  }

  .new:hover {
    color: var(--color-text);
  }
</style>
