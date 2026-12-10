<script lang="ts" module>
  export interface TourActions {
    margin: () => void;
    askedBefore: () => void;
    catchIt: () => void;
    echo: () => void;
    stepAway: () => void;
    park: () => void;
    roughDay: () => void;
    wander: () => void;
    endRound: () => void;
    desk: () => void;
    bank: () => void;
    brief: () => void;
    shutdown: () => void;
    nextMorning: () => void;
    limit: (on: boolean) => void;
    reset: () => void;
  }
</script>

<script lang="ts">
  import Icon from "$shared/ui/Icon";
  import IconButton from "$shared/ui/IconButton";
  import Switch from "$shared/ui/Switch";
  import { Cancel01Icon, Refresh01Icon, Tick02Icon } from "@hugeicons/core-free-icons";

  let {
    actions,
    limited,
    onclose,
  }: { actions: TourActions; limited: boolean; onclose: () => void } = $props();

  interface Step {
    id: string;
    title: string;
    body: string;
    try?: string;
    buttons: Array<{ label: string; run: () => void }>;
  }

  const steps: Step[] = [
    {
      id: "margin",
      title: "Comment on anything",
      body: "Select a sentence on a page. Write a note to yourself, or ask Claude or ChatGPT about it, right beside the page.",
      try: "Return saves a note. ⌘ Return asks. Try the ✦ button for saved questions like “Poke holes”.",
      buttons: [{ label: "Show me", run: () => actions.margin() }],
    },
    {
      id: "asked",
      title: "Never ask twice",
      body: "Two days ago you asked Claude how deep discounts are. Start asking it again in Margin, and it shows you the answer you already have.",
      try: "Type “how deep are discounts this year” in Margin.",
      buttons: [{ label: "Show me", run: () => actions.askedBefore() }],
    },
    {
      id: "catch",
      title: "Catch a thought",
      body: "One key, from anywhere. It files itself: tasks go to Loose ends, decisions to your Brief, the rest to the Inbox.",
      try: "Try “Promise Maya the deck by Friday” or “Decided: annual is the default”.",
      buttons: [{ label: "Open Catch (⌥ Space)", run: () => actions.catchIt() }],
    },
    {
      id: "echo",
      title: "Connect the dots",
      body: "Echo quietly shows what you already know that relates to this page: an old note, a promise, a decision. Hide anything that's off.",
      buttons: [{ label: "Show me", run: () => actions.echo() }],
    },
    {
      id: "away",
      title: "Where was I?",
      body: "Come back after a break and Right Lane tells you what you were doing and the next step. No digging.",
      buttons: [{ label: "Step away 20 minutes", run: () => actions.stepAway() }],
    },
    {
      id: "park",
      title: "Park a lane",
      body: "Switching tasks? Park closes this lane's tabs with a one-line note. They come back together when you return.",
      buttons: [{ label: "Park Pricing", run: () => actions.park() }],
    },
    {
      id: "rough",
      title: "Rough day",
      body: "For the days your head won't settle. Shows only the bare minimum, folds other lanes away, offers tiny first steps, and checks in gently.",
      buttons: [
        { label: "Turn on Rough day", run: () => actions.roughDay() },
        { label: "Wander off to a video", run: () => actions.wander() },
        { label: "Finish a focus round", run: () => actions.endRound() },
      ],
    },
    {
      id: "desk",
      title: "Write and think",
      body: "Desk is a quiet page for drafts. Dump first, then Shape or Sharpen, or have it read as Maya before Maya does.",
      buttons: [{ label: "Open Desk", run: () => actions.desk() }],
    },
    {
      id: "bank",
      title: "Your private Bank",
      body: "Every note, page you marked up and caught thought, as plain Markdown files on your Mac. The Brief is what Claude and ChatGPT should know about you.",
      buttons: [
        { label: "Open Bank", run: () => actions.bank() },
        { label: "Open Brief", run: () => actions.brief() },
      ],
    },
    {
      id: "day",
      title: "End and start the day",
      body: "Shut down empties your head and saves tomorrow's first step. In the morning, Start here shows it to you.",
      buttons: [
        { label: "Shut down", run: () => actions.shutdown() },
        { label: "Jump to next morning", run: () => actions.nextMorning() },
      ],
    },
  ];

  let tried = $state<Record<string, boolean>>({});

  function run(step: Step, button: Step["buttons"][number]) {
    tried[step.id] = true;
    button.run();
  }
</script>

<aside class="tour" aria-label="Try it">
  <header>
    <div>
      <h2>Try it</h2>
      <p>Ten things to try. Do them in any order.</p>
    </div>
    <IconButton
      icon={Cancel01Icon}
      size={14}
      buttonSize={26}
      label="Hide the tour"
      onclick={onclose}
    />
  </header>

  <ol>
    {#each steps as step, index (step.id)}
      <li class:tried={tried[step.id]}>
        <span class="n"
          >{#if tried[step.id]}<Icon icon={Tick02Icon} size={12} strokeWidth={2.4} />{:else}{index +
              1}{/if}</span
        >
        <div class="body">
          <h3>{step.title}</h3>
          <p>{step.body}</p>
          {#if step.try}<p class="try">{step.try}</p>{/if}
          <div class="buttons">
            {#each step.buttons as button (button.label)}
              <button type="button" onclick={() => run(step, button)}>{button.label}</button>
            {/each}
          </div>
        </div>
      </li>
    {/each}
  </ol>

  <footer>
    <Switch
      label="Pretend ChatGPT hit its plan limit"
      description="See what happens when an engine can't answer."
      checked={limited}
      onchange={actions.limit}
    />
    <button type="button" class="reset" onclick={actions.reset}
      ><Icon icon={Refresh01Icon} size={13} /> Reset sample data</button
    >
    <p class="fine">
      Everything here is sample data, kept only in this browser. Answers are canned; nothing is sent
      to Claude or ChatGPT.
    </p>
  </footer>
</aside>

<style>
  .tour {
    display: flex;
    flex-direction: column;
    width: 300px;
    min-height: 0;
    padding: 10px 10px 10px 4px;
  }

  header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    padding: 6px 4px 10px 10px;
  }

  h2 {
    margin: 0;
    font-size: var(--text-object-title);
    font-weight: 650;
  }

  header p {
    margin: 2px 0 0;
    color: var(--color-muted);
    font-size: var(--text-label);
  }

  ol {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 6px;
    min-height: 0;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
  }

  li {
    display: flex;
    gap: 10px;
    padding: 10px 12px 12px 10px;
    border-radius: var(--radius-card);
    background: var(--color-fill);
  }

  .n {
    display: grid;
    flex: none;
    place-items: center;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: var(--color-control);
    color: var(--color-label-secondary);
    font-size: var(--text-caption);
    font-weight: 700;
  }

  .tried .n {
    background: var(--color-success);
    color: var(--color-on-lit);
  }

  .body {
    min-width: 0;
  }

  h3 {
    margin: 2px 0 4px;
    font-size: var(--text-body);
    font-weight: 650;
  }

  .body p {
    margin: 0 0 6px;
    color: var(--color-label-secondary);
    font-size: var(--text-label);
    line-height: 1.45;
  }

  .body .try {
    color: var(--color-muted);
  }

  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-block-start: 8px;
  }

  .buttons button {
    min-height: 26px;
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

  .buttons button:hover {
    background: var(--color-lit-hover);
  }

  footer {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px 8px 4px 10px;
  }

  .reset {
    display: inline-flex;
    align-items: center;
    align-self: flex-start;
    gap: 5px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-label-secondary);
    font: inherit;
    font-size: var(--text-label);
    cursor: pointer;
  }

  .fine {
    margin: 0;
    color: var(--color-faint);
    font-size: var(--text-caption);
    line-height: 1.45;
  }
</style>
