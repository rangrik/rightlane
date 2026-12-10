<script lang="ts">
  import type { PageKind, Tab } from "$domain/rightlane";
  import { KEYS, type RightLaneView, useRightLane } from "$features/rightlane";
  import Icon from "$shared/ui/Icon";
  import KeyHint from "$shared/ui/KeyHint";
  import Switch from "$shared/ui/Switch";
  import {
    Add01Icon,
    Bug01Icon,
    Cancel01Icon,
    CheckListIcon,
    Comment01Icon,
    File01Icon,
    Globe02Icon,
    InboxIcon,
    LibraryIcon,
    LifebuoyIcon,
    ParkingAreaSquareIcon,
    PencilEdit02Icon,
    UserIcon,
    Video01Icon,
  } from "@hugeicons/core-free-icons";
  import { PAGES } from "./fixtures/pages";

  let {
    activeTab,
    activeView,
    marginOpen,
    rail = false,
    onopentab,
    onclosetab,
    onview,
    onmargin,
    oncatch,
    onunpark,
    onlane,
    onopenpage,
    onrough,
  }: {
    activeTab: string | null;
    activeView: RightLaneView | null;
    marginOpen: boolean;
    /** Icons only, while a tool panel takes the room. */
    rail?: boolean;
    onopentab: (id: string) => void;
    onclosetab: (id: string) => void;
    onview: (view: RightLaneView) => void;
    onmargin: () => void;
    oncatch: () => void;
    onunpark: (id: string) => void;
    onlane: (id: string) => void;
    onopenpage: (url: string) => void;
    onrough: (on: boolean) => void;
  } = $props();

  const { store } = useRightLane();
  let adding = $state(false);
  let otherLanes = $state(false);

  const tabs = $derived(store.tabsIn(store.lane));
  const parked = $derived(store.data.parked.filter((set) => set.lane === store.lane));
  const owed = $derived(
    store.data.tasks.filter((task) => !task.done && (task.to || task.mustToday)).length,
  );
  const closed = $derived(
    PAGES.filter((page) => !store.data.tabs.some((tab) => tab.source.url === page.source.url)),
  );
  // Rough day: fewer choices. Other lanes fold away.
  const lanes = $derived(
    store.roughDay && !otherLanes
      ? store.data.lanes.filter((lane) => lane.id === store.lane)
      : store.data.lanes,
  );

  const kindIcon: Record<PageKind, typeof Globe02Icon> = {
    article: Globe02Icon,
    doc: File01Icon,
    video: Video01Icon,
    chat: Comment01Icon,
    issue: Bug01Icon,
  };

  function tabIcon(tab: Tab) {
    return kindIcon[tab.kind];
  }

  const tools: Array<{
    view: RightLaneView;
    name: string;
    icon: typeof InboxIcon;
    keys?: string[];
  }> = [
    { view: "ends", name: "Loose ends", icon: CheckListIcon, keys: KEYS.ends.label },
    { view: "bank", name: "Bank", icon: LibraryIcon, keys: KEYS.bank.label },
    { view: "brief", name: "Brief", icon: UserIcon },
    { view: "desk", name: "Desk", icon: PencilEdit02Icon },
  ];
</script>

<nav class="sidebar" class:rail aria-label="Right Lane">
  <div class="lights" aria-hidden="true"><i></i><i></i><i></i></div>

  {#if !rail}
    <section class="lanes" aria-label="Lanes">
      <h2>Lanes</h2>
      {#each lanes as lane (lane.id)}
        <button
          type="button"
          class="lane"
          data-hue={lane.hue}
          aria-current={lane.id === store.lane ? "true" : undefined}
          onclick={() => onlane(lane.id)}
        >
          <span class="dot"></span>
          <span class="name">{lane.name}</span>
          <span class="count">{store.tabsIn(lane.id).length || ""}</span>
        </button>
      {/each}
      {#if store.roughDay && store.data.lanes.length > 1}
        <button type="button" class="more" onclick={() => (otherLanes = !otherLanes)}>
          {otherLanes
            ? "Hide other lanes"
            : `${store.data.lanes.length - 1} other lanes, folded for today`}
        </button>
      {/if}
    </section>
  {/if}

  <button type="button" class="catch" onclick={oncatch} title="Catch a thought">
    <Icon icon={InboxIcon} size={16} />
    {#if !rail}<span>Catch a thought</span><KeyHint keys={KEYS.catch.label} />{/if}
  </button>

  <section class="tabs" aria-label="Tabs">
    {#if !rail}<h2>Tabs</h2>{/if}
    {#each tabs as tab (tab.id)}
      <div class="tab" aria-current={activeTab === tab.id ? "page" : undefined}>
        <button
          type="button"
          class="open"
          title={tab.source.title}
          onclick={() => onopentab(tab.id)}
        >
          <Icon icon={tabIcon(tab)} size={15} />
          {#if !rail}
            <span class="title">{tab.source.title}</span>
            {#if store.cardsFor(tab.source.url).length}
              <span class="noted" title="You have notes on this page"
                ><Icon icon={Comment01Icon} size={11} /></span
              >
            {/if}
          {/if}
        </button>
        {#if !rail}
          <button
            type="button"
            class="close"
            aria-label="Close {tab.source.title}"
            onclick={() => onclosetab(tab.id)}><Icon icon={Cancel01Icon} size={11} /></button
          >
          <span class="progress" style:--read={tab.read} aria-hidden="true"></span>
        {/if}
      </div>
    {/each}
    {#if !rail}
      {#if tabs.length === 0}<p class="empty">No tabs in this lane.</p>{/if}
      {#each parked as set (set.id)}
        <button
          type="button"
          class="parked"
          onclick={() => onunpark(set.id)}
          title="Pick these tabs up again"
        >
          <Icon icon={ParkingAreaSquareIcon} size={15} />
          <span class="title">Parked: “{set.note}”</span>
          <span class="count">{set.tabs.length}</span>
        </button>
      {/each}
      <button type="button" class="add" aria-expanded={adding} onclick={() => (adding = !adding)}>
        <Icon icon={Add01Icon} size={14} /> Open a sample page
      </button>
      {#if adding}
        <div class="samples">
          {#each closed as page (page.source.url)}
            <button
              type="button"
              onclick={() => {
                onopenpage(page.source.url);
                adding = false;
              }}><Icon icon={kindIcon[page.kind]} size={13} /> {page.source.title}</button
            >
          {:else}
            <p class="empty">All sample pages are open.</p>
          {/each}
        </div>
      {/if}
    {/if}
  </section>

  <section class="tools" aria-label="Tools">
    <button
      type="button"
      class="tool"
      aria-pressed={marginOpen}
      title="Margin: notes and questions beside the page"
      onclick={onmargin}
    >
      <Icon icon={Comment01Icon} size={16} />
      {#if !rail}<span>Margin</span><KeyHint keys={KEYS.margin.label} />{/if}
    </button>
    {#each tools as tool (tool.view)}
      <button
        type="button"
        class="tool"
        aria-current={activeView === tool.view ? "page" : undefined}
        title={tool.name}
        onclick={() => onview(tool.view)}
      >
        <Icon icon={tool.icon} size={16} />
        {#if !rail}
          <span>{tool.name}</span>
          {#if tool.view === "ends" && owed}<span class="badge">{owed}</span>{/if}
          {#if tool.keys}<KeyHint keys={tool.keys} />{/if}
        {/if}
      </button>
    {/each}
    {#if rail}
      <button
        type="button"
        class="tool"
        aria-pressed={store.roughDay}
        title="Rough day"
        onclick={() => onrough(!store.roughDay)}><Icon icon={LifebuoyIcon} size={16} /></button
      >
    {:else}
      <div class="rough" class:on={store.roughDay}>
        <Switch
          label="Rough day"
          description="Fewer choices, bigger nudges"
          checked={store.roughDay}
          onchange={onrough}
        />
      </div>
    {/if}
  </section>
</nav>

<style>
  .sidebar {
    display: flex;
    flex-direction: column;
    gap: 14px;
    width: 248px;
    min-height: 0;
    padding: 10px 8px 10px 10px;
  }

  .sidebar.rail {
    align-items: center;
    width: 48px;
    padding-inline: 4px;
  }

  .lights {
    display: flex;
    gap: 8px;
    height: 22px;
    padding: 4px 6px;
  }

  .rail .lights {
    flex-direction: column;
    height: auto;
    gap: 6px;
  }

  .lights i {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--color-fill-strong);
  }

  h2 {
    margin: 0 8px 4px;
    color: var(--color-muted);
    font-size: var(--text-caption);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }

  section {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-height: 0;
  }

  .rail section {
    align-items: center;
  }

  .tabs {
    flex: 1;
    overflow-y: auto;
  }

  button {
    color: inherit;
    font: inherit;
  }

  .lane,
  .open,
  .parked,
  .tool,
  .add {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 30px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--radius-row);
    background: none;
    color: var(--color-label-secondary);
    font-size: var(--text-body);
    text-align: start;
    cursor: pointer;
  }

  .open {
    padding-inline-end: 26px;
  }

  .parked {
    color: var(--color-muted);
    font-size: var(--text-label);
  }

  .add {
    margin-block-start: 4px;
    color: var(--color-muted);
    font-size: var(--text-label);
  }

  .rail .open,
  .rail .tool {
    justify-content: center;
    width: 34px;
    min-height: 34px;
    padding: 0;
  }

  .lane:hover,
  .open:hover,
  .parked:hover,
  .tool:hover,
  .add:hover {
    background: var(--row-hover);
    color: var(--color-text);
  }

  .lane[aria-current="true"],
  .tab[aria-current="page"] .open,
  .tool[aria-current="page"],
  .tool[aria-pressed="true"] {
    background: var(--row-active);
    color: var(--color-text);
  }

  .lane[aria-current="true"] {
    font-weight: 600;
  }

  .dot {
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--color-soft-sky);
  }

  .lane[data-hue="lemon"] .dot {
    background: var(--color-soft-lemon);
  }

  .lane[data-hue="lilac"] .dot {
    background: var(--color-soft-lilac);
  }

  .lane[data-hue="mint"] .dot {
    background: var(--color-soft-mint);
  }

  .lane[data-hue="peach"] .dot {
    background: var(--color-soft-peach);
  }

  .lane[data-hue="rose"] .dot {
    background: var(--color-soft-rose);
  }

  .name,
  .title {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .count {
    color: var(--color-faint);
    font-size: var(--text-caption);
  }

  .more {
    padding: 2px 8px;
    border: 0;
    background: none;
    color: var(--color-muted);
    font-size: var(--text-caption);
    text-align: start;
    cursor: pointer;
  }

  .catch {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 34px;
    padding: 0 8px 0 10px;
    border: 0;
    border-radius: var(--radius-control);
    background: var(--color-control);
    box-shadow: var(--shadow-control);
    color: var(--color-text);
    font-size: var(--text-body);
    font-weight: 500;
    cursor: pointer;
  }

  .catch span {
    flex: 1;
    text-align: start;
  }

  .rail .catch {
    justify-content: center;
    width: 34px;
    padding: 0;
  }

  .catch:hover {
    background: var(--color-control-hover);
  }

  .tab {
    position: relative;
    display: flex;
    align-items: center;
  }

  .rail .tab {
    justify-content: center;
  }

  .noted {
    display: inline-grid;
    color: var(--color-soft-lemon-ink);
  }

  .close {
    position: absolute;
    right: 4px;
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-inset);
    background: none;
    color: var(--color-muted);
    cursor: pointer;
    opacity: 0;
  }

  .close:hover {
    background: var(--color-fill-hover);
    color: var(--color-text);
  }

  .close:focus-visible,
  .tab:hover .close {
    opacity: 1;
  }

  .progress {
    --read: 0;

    position: absolute;
    bottom: 2px;
    left: 32px;
    width: calc((100% - 64px) * var(--read));
    height: 2px;
    border-radius: 2px;
    background: var(--color-soft-lemon);
    opacity: 0.6;
    pointer-events: none;
  }

  .samples {
    display: flex;
    flex-direction: column;
    gap: 1px;
    padding: 4px;
    border-radius: var(--radius-row);
    background: var(--color-fill);
  }

  .samples button {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 26px;
    padding: 0 6px;
    border: 0;
    border-radius: var(--radius-inset);
    background: none;
    color: var(--color-label-secondary);
    font-size: var(--text-label);
    text-align: start;
    cursor: pointer;
  }

  .samples button:hover {
    background: var(--row-hover);
    color: var(--color-text);
  }

  .empty {
    margin: 4px 8px;
    color: var(--color-faint);
    font-size: var(--text-caption);
  }

  .tool span:first-of-type {
    flex: 1;
  }

  .tool :global(.ui-keys) {
    opacity: 0.6;
  }

  .badge {
    flex: none;
    min-width: 18px;
    padding: 0 5px;
    border-radius: var(--radius-capsule);
    background: var(--color-soft-peach-wash);
    color: var(--color-soft-peach-ink);
    font-size: var(--text-caption);
    font-weight: 650;
    text-align: center;
  }

  .rough {
    margin-block-start: 8px;
    padding: 8px 10px;
    border-radius: var(--radius-row);
    background: var(--color-fill);
  }

  .rough.on {
    background: var(--color-soft-mint-wash);
  }
</style>
