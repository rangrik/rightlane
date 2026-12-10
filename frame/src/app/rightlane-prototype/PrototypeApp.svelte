<script lang="ts">
  import "$styles/global.css";
  import type { CatchContext, QuoteAnchor, Resume, RightLaneData } from "$domain/rightlane";
  import { RightLane, newId, whereWasI } from "$domain/rightlane";
  import {
    BankView,
    BareMinimum,
    BriefView,
    CatchBox,
    CheckIn,
    commandFor,
    DeskView,
    DriftCheck,
    EndsView,
    MarginPanel,
    NowBar,
    ParkSheet,
    provideRightLane,
    ShutdownSheet,
    StartHere,
    WhereWasI,
    type PageBridge,
    type RightLaneView,
    type Shell,
  } from "$features/rightlane";
  import Icon from "$shared/ui/Icon";
  import KeyHint from "$shared/ui/KeyHint";
  import { Comment01Icon, Mortarboard01Icon } from "@hugeicons/core-free-icons";
  import { ANCHORING, BENCHMARK, pageFor, pageText, VIDEO } from "./fixtures/pages";
  import { DRAFT_ID, sampleData } from "./fixtures/data";
  import { MockPort } from "./fixtures/mock-port";
  import SamplePageView from "./SamplePageView.svelte";
  import Sidebar from "./Sidebar.svelte";
  import Tour, { type TourActions } from "./Tour.svelte";

  const MIN = 60_000;

  // The guide moves time forward ("step away", "next morning"); everything
  // that reads the clock goes through this shift.
  let shift = $state(0);
  const clock = () => Date.now() + shift;
  const port = new MockPort(clock);
  const store = new RightLane(port, clock);

  type Stage =
    { kind: "tab"; id: string } | { kind: "view"; view: RightLaneView; focus: string | null };
  type Overlay = "catch" | "park" | "bare" | "checkin" | "shutdown" | "start";

  let stage = $state<Stage>({ kind: "tab", id: "tab-anchoring" });
  let marginOpen = $state(false);
  let marginQuote = $state<QuoteAnchor | null>(null);
  let marginFocus = $state<string | null>(null);
  let marginFocusKey = $state(0);
  // The guide sits beside the window when there is room, and over it when not.
  let width = $state(window.innerWidth);
  const roomy = $derived(width >= 1180);
  let tourOpen = $state(window.innerWidth >= 1180);
  let overlay = $state<Overlay | null>(null);
  let catchContext = $state<CatchContext>({ lane: "" });
  let resume = $state<{ resume: Resume; away?: number } | null>(null);
  let driftOk = $state<string | null>(null);
  let selected = $state(false);
  let limited = $state(false);
  let toasts = $state<Array<{ id: string; message: string; undo?: () => void }>>([]);
  let pageView: SamplePageView | undefined = $state();

  const tab = $derived.by(() => {
    const current = stage;
    return current.kind === "tab"
      ? store.data.tabs.find((item) => item.id === current.id)
      : undefined;
  });
  const sample = $derived(tab ? pageFor(tab.source.url) : undefined);
  const view = $derived(stage.kind === "view" ? stage : null);
  const drifting = $derived(store.roughDay && tab?.kind === "video" && driftOk !== tab.id);
  const quotes = $derived(
    tab
      ? store
          .cardsFor(tab.source.url)
          .map((card) => card.quote)
          .filter((quote) => quote !== null)
      : [],
  );

  const page: PageBridge = {
    source: () => tab?.source ?? null,
    selection: () => pageView?.selection() ?? null,
    reveal: (quote) => pageView?.reveal(quote) ?? false,
    text: () => (sample ? pageText(sample) : ""),
  };

  const shell: Shell = {
    openUrl: (url) => openPage(url),
    openCard(cardId) {
      const card = store.data.cards.find((item) => item.id === cardId);
      if (!card) return;
      if (card.source.url.startsWith("bank:")) {
        go({ kind: "view", view: "desk", focus: card.source.url.slice(5) });
        return;
      }
      openPage(card.source.url);
      marginOpen = true;
      marginFocus = cardId;
    },
    openView: (target, id) => go({ kind: "view", view: target, focus: id ?? null }),
    toast(message, undo) {
      const id = newId("toast");
      toasts.push({ id, message, ...(undo ? { undo } : {}) });
      setTimeout(() => dismiss(id), undo ? 7000 : 4500);
    },
  };

  provideRightLane({ store, page, shell });

  void store.start();

  // Keep the sample data for the next visit.
  $effect(() => {
    if (store.ready) port.mirror($state.snapshot(store.data) as RightLaneData);
  });

  function dismiss(id: string) {
    toasts = toasts.filter((toast) => toast.id !== id);
  }

  function go(next: Stage) {
    stage = next;
    resume = null;
    selected = false;
    if (next.kind === "view") {
      marginOpen = false;
      return;
    }
    // The Trail notes what is being read, once per page in a row.
    const shown = store.data.tabs.find((item) => item.id === next.id);
    const last = store.data.trail.at(-1);
    if (shown && last?.source?.url !== shown.source.url)
      store.note(`Reading “${shown.source.title}”`, shown.source, shown.lane);
  }

  /** Shows a page: its tab if open (in any lane), or a new tab in this lane. */
  function openPage(url: string) {
    const open = store.data.tabs.find((item) => item.source.url === url);
    if (open) {
      if (open.lane !== store.lane) store.switchLane(open.lane);
      go({ kind: "tab", id: open.id });
      return;
    }
    const found = pageFor(url);
    if (!found) {
      shell.toast("That page isn't part of the sample.");
      return;
    }
    const fresh = {
      id: newId("tab"),
      lane: store.lane,
      source: found.source,
      kind: found.kind,
      read: 0,
    };
    store.openTab(fresh);
    store.note(`Opened ${found.source.title}`, found.source);
    go({ kind: "tab", id: fresh.id });
    const count = store.tabsIn(store.lane).length;
    if (store.roughDay && count >= 5)
      shell.toast(`That's ${count} tabs in ${store.currentLane?.name}. Park a few? ⌥P`);
  }

  function firstTab(lane: string) {
    return store.tabsIn(lane).find((item) => item.kind !== "video") ?? store.tabsIn(lane)[0];
  }

  function switchLane(id: string) {
    if (id === store.lane) return;
    store.switchLane(id);
    const first = firstTab(id);
    go(first ? { kind: "tab", id: first.id } : { kind: "view", view: "ends", focus: null });
    const found = whereWasI(store.data, id);
    if (found) resume = { resume: found };
  }

  /** Goes back into a lane: an open page, else its parked tabs, else Loose ends. */
  function enter(lane: string, source?: string) {
    if (lane !== store.lane) store.switchLane(lane);
    if (source && store.data.tabs.some((item) => item.source.url === source)) {
      openPage(source);
      return;
    }
    const open = store.tabsIn(lane).find((item) => item.kind !== "video");
    if (open) {
      go({ kind: "tab", id: open.id });
      return;
    }
    const parked = store.data.parked.findLast((set) => set.lane === lane);
    if (parked) unpark(parked.id);
    else go({ kind: "view", view: "ends", focus: null });
  }

  function pickUp() {
    const target = resume?.resume;
    resume = null;
    if (target) enter(target.lane, target.source?.url);
  }

  function unpark(id: string) {
    const set = store.data.parked.find((item) => item.id === id);
    if (!set) return;
    const tabs = store.unpark(id);
    if (set.lane !== store.lane) store.switchLane(set.lane);
    const first = tabs[0];
    if (first) go({ kind: "tab", id: first.id });
    shell.toast(`Picked up: “${set.note}”`);
  }

  function closeTab(id: string) {
    store.closeTab(id);
    if (stage.kind === "tab" && stage.id === id) {
      const next = firstTab(store.lane);
      go(next ? { kind: "tab", id: next.id } : { kind: "view", view: "ends", focus: null });
    }
  }

  function openCatch() {
    const source = tab?.source;
    const selection = pageView?.selection()?.exact;
    catchContext = {
      lane: store.lane,
      ...(source ? { source } : {}),
      ...(selection ? { selection } : {}),
    };
    overlay = "catch";
  }

  function toggleMargin() {
    if (marginOpen) {
      marginOpen = false;
      return;
    }
    marginOpen = true;
    const quote = pageView?.selection();
    if (quote) marginQuote = quote;
    marginFocusKey += 1;
    selected = false;
  }

  function picked(quote: QuoteAnchor | null) {
    if (!quote) {
      selected = false;
      return;
    }
    if (marginOpen) {
      marginQuote = quote;
      marginFocusKey += 1;
    } else selected = true;
  }

  function setRough(on: boolean) {
    store.roughDay = on;
    if (on) {
      store.note("Turned on Rough day");
      overlay = "bare";
    } else shell.toast("Rough day is off. Everything's back.");
  }

  function roundEnded() {
    store.endFocus();
    if (store.roughDay) overlay = "checkin";
    else shell.toast("Focus round done. Nice. Say what's next in the Now bar.");
  }

  function untangle() {
    overlay = null;
    const next = store.currentLane?.next ?? "this";
    const note = {
      id: newId("note"),
      folder: "inbox" as const,
      title: `Stuck on: ${next}`,
      body: `# Stuck on: ${next}\n\nWhat I'm trying to do:\n\nWhat's in the way:\n`,
      at: store.now(),
      lane: store.lane,
    };
    store.saveNote(note);
    go({ kind: "view", view: "desk", focus: note.id });
  }

  function keydown(event: KeyboardEvent) {
    const command = commandFor(event);
    if (!command) return;
    if (overlay && command !== "catch") return;
    event.preventDefault();
    if (command === "catch") openCatch();
    else if (command === "margin") toggleMargin();
    else if (command === "park") overlay = "park";
    else if (command === "rough") setRough(!store.roughDay);
    else if (command === "bank") go({ kind: "view", view: "bank", focus: null });
    else if (command === "ends") go({ kind: "view", view: "ends", focus: null });
  }

  /** Over a narrow window the guide steps aside once a step is shown. */
  function closing(all: TourActions): TourActions {
    const wrapped = { ...all };
    for (const key of Object.keys(all) as Array<keyof TourActions>) {
      if (key === "limit" || key === "reset") continue;
      const run = all[key] as () => void;
      (wrapped[key] as () => void) = () => {
        tourOpen = false;
        run();
      };
    }
    return wrapped;
  }

  const actions: TourActions = {
    margin() {
      openPage(ANCHORING.url);
      marginOpen = true;
      const quote = {
        exact: "Customers anchor on the first price they see.",
        prefix: "",
        suffix: "Every later number on the page",
      };
      marginQuote = quote;
      marginFocusKey += 1;
      setTimeout(() => pageView?.reveal(quote), 300);
    },
    askedBefore() {
      openPage(ANCHORING.url);
      marginOpen = true;
      marginQuote = null;
      marginFocusKey += 1;
    },
    catchIt: () => openCatch(),
    echo() {
      openPage(BENCHMARK.url);
      marginOpen = true;
    },
    stepAway() {
      shift += 20 * MIN;
      const found = whereWasI(store.data, store.lane);
      if (found) resume = { resume: found, away: 20 * MIN };
    },
    park() {
      if (store.lane !== "pricing") switchLane("pricing");
      resume = null;
      overlay = "park";
    },
    roughDay: () => setRough(true),
    wander() {
      if (!store.roughDay) store.roughDay = true;
      driftOk = null;
      openPage(VIDEO.url);
    },
    endRound() {
      store.startFocus(25);
      store.endFocus();
      overlay = "checkin";
    },
    desk: () => go({ kind: "view", view: "desk", focus: DRAFT_ID }),
    bank: () => go({ kind: "view", view: "bank", focus: null }),
    brief: () => go({ kind: "view", view: "brief", focus: null }),
    shutdown: () => (overlay = "shutdown"),
    nextMorning() {
      const now = new Date(clock());
      const morning = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 8, 30);
      shift += morning.getTime() - now.getTime();
      resume = null;
      overlay = "start";
    },
    limit(on) {
      limited = on;
      port.limitChatgpt = on;
      if (on) store.engine = "both";
    },
    reset() {
      port.reset();
      shift = 0;
      store.data = sampleData(Date.now());
      store.lane = "pricing";
      store.roughDay = false;
      store.endFocus();
      limited = false;
      port.limitChatgpt = false;
      overlay = null;
      marginOpen = false;
      marginQuote = null;
      driftOk = null;
      go({ kind: "tab", id: "tab-anchoring" });
      shell.toast("Sample data reset.");
    },
  };
</script>

<svelte:window onkeydown={keydown} bind:innerWidth={width} />

{#if store.ready}
  <div class="proto" class:docked={tourOpen && roomy}>
    <Sidebar
      activeTab={stage.kind === "tab" ? stage.id : null}
      activeView={view?.view ?? null}
      {marginOpen}
      rail={marginOpen || width < 900}
      onopentab={(id) => go({ kind: "tab", id })}
      onclosetab={closeTab}
      onview={(target) => go({ kind: "view", view: target, focus: null })}
      onmargin={toggleMargin}
      oncatch={openCatch}
      onunpark={unpark}
      onlane={switchLane}
      onopenpage={openPage}
      onrough={setRough}
    />

    {#if marginOpen}
      <div class="tool-panel">
        <MarginPanel
          bind:quote={marginQuote}
          focus={marginFocus}
          focusKey={marginFocusKey}
          onclose={() => (marginOpen = false)}
        />
      </div>
    {/if}

    <div class="stage">
      <NowBar onpark={() => (overlay = "park")} oncatch={openCatch} onroundend={roundEnded} />
      {#if drifting && tab}
        <DriftCheck
          pageTitle={tab.source.title}
          onback={() => {
            const back = firstTab(store.lane);
            if (back && back.kind !== "video") go({ kind: "tab", id: back.id });
            else go({ kind: "view", view: "ends", focus: null });
          }}
          onallow={() => {
            driftOk = tab?.id ?? null;
            shell.toast("Okay. I'll ask again in 10 minutes.");
          }}
        />
      {/if}

      <main class="content-pane page">
        {#if tab && sample}
          {#key tab.id}
            <SamplePageView
              bind:this={pageView}
              page={sample}
              read={tab.read}
              {quotes}
              onread={(share) => store.setRead(tab.id, share)}
              onselect={picked}
            />
          {/key}
        {:else if view?.view === "bank"}
          <BankView focus={view.focus} />
        {:else if view?.view === "brief"}
          <BriefView focus={view.focus} />
        {:else if view?.view === "ends"}
          <EndsView
            focus={view.focus}
            onshutdown={() => (overlay = "shutdown")}
            onunpark={unpark}
          />
        {:else if view?.view === "desk"}
          <DeskView focus={view.focus} />
        {:else}
          <div class="blank"><p>No page open in this lane.</p></div>
        {/if}

        {#if resume}
          <div class="resume">
            <WhereWasI
              resume={resume.resume}
              away={resume.away}
              onpickup={pickUp}
              ondismiss={() => (resume = null)}
            />
          </div>
        {/if}
      </main>

      {#if selected && !marginOpen}
        <div class="selection-pill" role="status">
          <span>Selected</span>
          <button type="button" onclick={toggleMargin}
            ><Icon icon={Comment01Icon} size={13} /> Comment <KeyHint keys={["⌥", "M"]} /></button
          >
          <button type="button" onclick={openCatch}>Catch <KeyHint keys={["⌥", "Space"]} /></button>
        </div>
      {/if}

      <div class="toasts" aria-live="polite">
        {#each toasts as toast (toast.id)}
          <div class="toast">
            <span>{toast.message}</span>
            {#if toast.undo}
              <button
                type="button"
                onclick={() => {
                  toast.undo?.();
                  dismiss(toast.id);
                }}>Undo</button
              >
            {/if}
          </div>
        {/each}
      </div>
    </div>

    {#if tourOpen}
      <div class="tour-wrap" class:floating={!roomy}>
        <Tour
          actions={roomy ? actions : closing(actions)}
          {limited}
          onclose={() => (tourOpen = false)}
        />
      </div>
    {:else}
      <button type="button" class="tour-tab" onclick={() => (tourOpen = true)}
        ><Icon icon={Mortarboard01Icon} size={15} /> Try it</button
      >
    {/if}
  </div>

  {#if overlay === "catch"}
    <CatchBox context={catchContext} onclose={() => (overlay = null)} />
  {:else if overlay === "park"}
    <ParkSheet
      onclose={() => {
        overlay = null;
        if (stage.kind === "tab" && !tab) {
          const next = firstTab(store.lane);
          go(next ? { kind: "tab", id: next.id } : { kind: "view", view: "ends", focus: null });
        }
      }}
    />
  {:else if overlay === "bare"}
    <BareMinimum onclose={() => (overlay = null)} />
  {:else if overlay === "checkin"}
    <CheckIn
      onclose={() => (overlay = null)}
      onpark={() => (overlay = "park")}
      onuntangle={untangle}
    />
  {:else if overlay === "shutdown"}
    <ShutdownSheet onclose={() => (overlay = null)} />
  {:else if overlay === "start"}
    <StartHere
      onclose={() => (overlay = null)}
      onstart={(lane) => {
        overlay = null;
        enter(lane);
      }}
    />
  {/if}
{/if}

<style>
  .proto {
    display: flex;
    height: 100vh;
    min-height: 0;
    padding: 8px 8px 8px 0;
    overflow: hidden;
  }

  .proto.docked {
    padding-inline-end: 0;
  }

  .tool-panel {
    display: flex;
    flex: none;
    flex-direction: column;
    width: min(360px, 42vw);
    min-height: 0;
    margin-inline-end: 8px;
    border-radius: var(--radius-panel);
    background: var(--color-surface);
  }

  .stage {
    position: relative;
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
    min-height: 0;
  }

  .page {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }

  .blank {
    display: grid;
    height: 100%;
    place-items: center;
    color: var(--color-muted);
  }

  .resume {
    position: absolute;
    inset: 0;
    z-index: 5;
    display: grid;
    place-items: center;
    padding: 24px;
    background: color-mix(in srgb, var(--color-page) 55%, transparent);
    backdrop-filter: blur(3px);
  }

  .selection-pill {
    position: absolute;
    bottom: 18px;
    left: 50%;
    z-index: 6;
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px 4px 4px 12px;
    border-radius: var(--radius-capsule);
    background: var(--color-float);
    box-shadow: var(--shadow-float);
    color: var(--color-muted);
    font-size: var(--text-label);
    translate: -50% 0;
  }

  .selection-pill button {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 28px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--radius-capsule);
    background: var(--color-control);
    color: var(--color-text);
    font: inherit;
    cursor: pointer;
  }

  .toast button {
    padding: 2px 8px;
    border: 0;
    border-radius: var(--radius-inset);
    background: var(--color-control);
    color: var(--color-text);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .selection-pill button:hover {
    background: var(--color-control-hover);
  }

  .toasts {
    position: absolute;
    bottom: 64px;
    left: 50%;
    z-index: 60;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    translate: -50% 0;
    pointer-events: none;
  }

  .toast {
    display: flex;
    align-items: center;
    gap: 12px;
    max-width: 520px;
    padding: 9px 10px 9px 14px;
    border-radius: var(--radius-control);
    background: var(--color-float);
    box-shadow: var(--shadow-float);
    font-size: var(--text-body);
    pointer-events: auto;
    animation: toast-in var(--motion-base) var(--ease-out);
  }

  .tour-wrap {
    display: flex;
    min-height: 0;
  }

  .tour-wrap.floating {
    position: fixed;
    top: 8px;
    right: 8px;
    bottom: 8px;
    z-index: 30;
    border-radius: var(--radius-panel);
    background: var(--color-raised);
    box-shadow: var(--shadow-overlay);
  }

  .tour-tab {
    position: fixed;
    right: 16px;
    bottom: 16px;
    z-index: 20;
    display: flex;
    align-items: center;
    gap: 6px;
    box-shadow: var(--shadow-float);
    padding: 6px 12px;
    border: 0;
    border-radius: var(--radius-capsule);
    background: var(--color-lit);
    color: var(--color-on-lit);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  @keyframes toast-in {
    from {
      opacity: 0;
      translate: 0 6px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .toast {
      animation: none;
    }
  }
</style>
