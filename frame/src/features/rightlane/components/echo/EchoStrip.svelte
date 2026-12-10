<script lang="ts">
  import type { EchoContext, EchoItem, EchoKind } from "$domain/rightlane";
  import { echoes } from "$domain/rightlane";
  import Icon from "$shared/ui/Icon";
  import {
    Cancel01Icon,
    CheckListIcon,
    Comment01Icon,
    Globe02Icon,
    Note01Icon,
    Route01Icon,
    Tick02Icon,
    UserIcon,
  } from "@hugeicons/core-free-icons";
  import { useRightLane } from "../../lib/context";
  import { ago } from "../../lib/time";

  let {
    context,
    limit = 3,
    louder = false,
    hideSamePageNotes = false,
  }: {
    context: EchoContext | null;
    limit?: number;
    /** Rough day: open by default, so the link is seen without a click. */
    louder?: boolean;
    /** Margin already shows the notes on this page. */
    hideSamePageNotes?: boolean;
  } = $props();

  const { store, shell } = useRightLane();
  let open = $state<boolean | null>(null);

  const items = $derived.by(() => {
    if (!context) return [];
    const found = echoes(context, store.data, store.now(), limit + 3);
    return found
      .filter((item) => !(hideSamePageNotes && item.kind === "comment" && item.url === context.url))
      .slice(0, limit);
  });

  const expanded = $derived(open ?? louder);

  const icons: Record<EchoKind, typeof Comment01Icon> = {
    comment: Comment01Icon,
    task: CheckListIcon,
    promise: UserIcon,
    decision: Tick02Icon,
    note: Note01Icon,
    page: Globe02Icon,
  };

  const kinds: Record<EchoKind, string> = {
    comment: "Your note",
    task: "Open task",
    promise: "Promise",
    decision: "Decision",
    note: "Bank note",
    page: "Page you read",
  };

  function go(item: EchoItem) {
    if (item.kind === "comment") shell.openCard(item.id);
    else if (item.kind === "task" || item.kind === "promise") shell.openView("ends", item.id);
    else if (item.kind === "decision") shell.openView("brief", item.id);
    else if (item.kind === "note") shell.openView("bank", item.id);
    else if (item.url) shell.openUrl(item.url);
  }

  function mute(item: EchoItem) {
    store.mute(item.id);
    shell.toast("Hidden. Echo won't show that one again.");
  }
</script>

{#if items.length}
  <section class="echo" class:louder>
    <button type="button" class="head" aria-expanded={expanded} onclick={() => (open = !expanded)}>
      <Icon icon={Route01Icon} size={14} />
      <span class="label">Echo</span>
      <span class="count"
        >{items.length} related from your Bank{#if !expanded}: {items[0]?.title}{/if}</span
      >
    </button>
    {#if expanded}
      <ul>
        {#each items as item (item.id)}
          <li>
            <button type="button" class="item" onclick={() => go(item)}>
              <span class="icon" data-kind={item.kind}
                ><Icon icon={icons[item.kind]} size={13} /></span
              >
              <span class="body">
                <span class="title">{item.title}</span>
                {#if item.snippet}<span class="snippet">{item.snippet}</span>{/if}
                <span class="why"
                  >{kinds[item.kind]} · {item.reason} · {ago(item.at, store.now())}</span
                >
              </span>
            </button>
            <button
              type="button"
              class="mute"
              title="Not related"
              aria-label="Not related: hide {item.title}"
              onclick={() => mute(item)}><Icon icon={Cancel01Icon} size={12} /></button
            >
          </li>
        {/each}
      </ul>
    {/if}
  </section>
{/if}

<style>
  .echo {
    display: flex;
    flex-direction: column;
    border-radius: var(--radius-row);
    background: var(--color-fill);
  }

  .louder {
    background: var(--color-soft-sky-wash);
    box-shadow: inset 0 0 0 1px var(--color-soft-sky-edge);
  }

  .head {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    min-height: 30px;
    padding: 0 10px;
    border: 0;
    background: none;
    color: var(--color-label-secondary);
    font: inherit;
    font-size: var(--text-label);
    text-align: start;
    cursor: pointer;
  }

  .label {
    color: var(--color-text);
    font-weight: 600;
  }

  .count {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0;
    padding: 0 4px 4px;
    list-style: none;
  }

  li {
    position: relative;
    display: flex;
  }

  .item {
    display: flex;
    flex: 1;
    gap: 8px;
    min-width: 0;
    padding: 6px 28px 6px 6px;
    border: 0;
    border-radius: var(--radius-inset);
    background: none;
    color: var(--color-text);
    font: inherit;
    text-align: start;
    cursor: pointer;
  }

  .item:hover {
    background: var(--row-hover);
  }

  .icon {
    display: grid;
    flex: none;
    place-items: center;
    width: 22px;
    height: 22px;
    border-radius: var(--radius-inset);
    background: var(--color-control);
    color: var(--color-label-secondary);
  }

  .icon[data-kind="promise"] {
    background: var(--color-soft-peach-wash);
    color: var(--color-soft-peach-ink);
  }

  .icon[data-kind="decision"] {
    background: var(--color-soft-mint-wash);
    color: var(--color-soft-mint-ink);
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
  }

  .title {
    overflow: hidden;
    font-size: var(--text-body);
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .snippet {
    display: -webkit-box;
    overflow: hidden;
    color: var(--color-label-secondary);
    font-size: var(--text-label);
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
  }

  .why {
    color: var(--color-muted);
    font-size: var(--text-caption);
  }

  .mute {
    position: absolute;
    top: 6px;
    right: 4px;
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-inset);
    background: none;
    color: var(--color-faint);
    cursor: pointer;
    opacity: 0;
  }

  .mute:hover {
    background: var(--color-fill-hover);
    color: var(--color-text);
  }

  .mute:focus-visible,
  li:hover .mute {
    opacity: 1;
  }
</style>
