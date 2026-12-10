import type { BankNote, Play, RightLaneData, Tab } from "$domain/rightlane";
import { ANCHORING, BENCHMARK, ISSUE, LAUNCH, RFC } from "./pages";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

const PLAYS: Play[] = [
  {
    id: "explain",
    name: "Explain simply",
    reads: "quote",
    prompt: "Explain the quoted passage in plain words, as if to a smart friend outside the field.",
  },
  {
    id: "claim",
    name: "Claim and evidence",
    reads: "page",
    prompt:
      "What does this claim, and what evidence does the document give for it? Use a short table.",
  },
  {
    id: "holes",
    name: "Poke holes",
    reads: "quote",
    prompt: "Give the three strongest objections to this passage, one line each.",
  },
  {
    id: "todo",
    name: "What do I do with this",
    reads: "lane",
    prompt: "Given my current work, what should I do with this? At most three concrete actions.",
  },
  {
    id: "future",
    name: "Summarize for future me",
    reads: "page",
    prompt: "Summarize this in two sentences for me reading it in three months.",
  },
  {
    id: "compare",
    name: "Compare with what I know",
    reads: "bank",
    prompt: "Compare this with what my notes already say. Cite the notes.",
  },
];

/** Tabs open when the prototype starts. */
const START_TABS: Tab[] = [
  { id: "tab-anchoring", lane: "pricing", source: ANCHORING, kind: "article", read: 0 },
  { id: "tab-benchmark", lane: "pricing", source: BENCHMARK, kind: "article", read: 0.6 },
  { id: "tab-rfc", lane: "auth", source: RFC, kind: "doc", read: 0.5 },
  { id: "tab-issue", lane: "auth", source: ISSUE, kind: "issue", read: 1 },
  { id: "tab-launch", lane: "launch", source: LAUNCH, kind: "doc", read: 0 },
];

export const DRAFT_ID = "note-launch-draft";

const DRAFT = `# Q1 launch post

We rebuilt pricing around one idea, which is that you should know what you will pay before you talk to anyone. There are three plans now and the middle one is the one most teams pick. Annual is the default because it is cheaper and because it is what most of you asked for in the survey we ran in October which had about four hundred answers.

The thing I want to explain next is why the Enterprise plan is on the page at all, since almost nobody buys it.
`;

export function sampleData(now: number): RightLaneData {
  const notes: BankNote[] = [
    {
      id: "note-inbox-1",
      folder: "inbox",
      title: "Ask Dev for the churn cohort query",
      body: "Ask Dev for the churn cohort query, the one split by first discount.",
      at: now - 3 * HOUR,
      lane: "pricing",
    },
    {
      id: "note-inbox-2",
      folder: "inbox",
      title: "Pricing page test: annual as the default",
      body: "Idea: an A/B test with annual billing as the default and the monthly equivalent in large type.",
      at: now - DAY - 2 * HOUR,
      lane: "pricing",
    },
    {
      id: "note-inbox-3",
      folder: "inbox",
      title: "Does token refresh break the mobile offline mode?",
      body: "Does token refresh break the mobile offline mode?\n\nFrom [RFC 014](https://docs.internal.example/rfc/014-signed-tokens)",
      at: now - 2 * DAY,
      lane: "auth",
    },
    {
      id: "note-analyst",
      folder: "sources",
      title: "Analyst report on discounting",
      body: "# Analyst report on discounting\n\n> Vendors that publish prices discount 9 points less than vendors that quote by hand.\n\n**Me**, Nov 30: This backs the case for keeping the pricing page public. See [[Anchoring notes]].",
      at: now - 10 * DAY,
      lane: "pricing",
    },
    {
      id: "note-anchoring",
      folder: "lanes",
      title: "Anchoring notes",
      body: "# Anchoring notes\n\n- The first number a buyer hears becomes the reference.\n- Enterprise tier exists partly to make Team look reasonable.\n- Open question: does annual-first billing count as an anchor too?",
      at: now - 6 * DAY,
      lane: "pricing",
    },
    {
      id: "note-pricing-log",
      folder: "lanes",
      title: "Pricing research: log",
      body: "# Pricing research: log\n\n- **Dec 8**: Read the benchmark. Asked Claude how deep discounts run.\n- **Dec 9**: Outlined the Q1 deck. Slide 3 needs the anchoring argument.\n- **Today**: Reading the anchoring article for quotes.",
      at: now - 40 * MIN,
      lane: "pricing",
    },
    {
      id: "note-auth-log",
      folder: "lanes",
      title: "Auth migration: log",
      body: "# Auth migration: log\n\n- **Dec 7**: Wrote RFC 014.\n- **Dec 8**: Decided refresh tokens rotate on every use.\n- **Dec 9**: Sam reviewed; open question on password changes.",
      at: now - DAY,
      lane: "auth",
    },
    {
      id: DRAFT_ID,
      folder: "lanes",
      title: "Q1 launch post",
      body: DRAFT,
      at: now - 2 * DAY,
      lane: "launch",
    },
    {
      id: "note-daily-yesterday",
      folder: "daily",
      title: "Yesterday",
      body: "# Start here\n\n- First: send Maya the deck outline.\n- Then: reply to Sam on RFC 014.\n\n# Shutdown\n\n- Parked: two pricing tabs, with a note.\n- Dropped: the old newsletter idea.",
      at: now - DAY,
    },
  ];

  return {
    lanes: [
      {
        id: "pricing",
        name: "Pricing research",
        hue: "lemon",
        next: "Pull three quotes on anchoring into the Q1 deck",
      },
      {
        id: "auth",
        name: "Auth migration",
        hue: "sky",
        next: "Answer Sam's question about password changes",
      },
      {
        id: "launch",
        name: "Q1 launch post",
        hue: "lilac",
        next: "Explain why the Enterprise plan is on the page",
      },
    ],
    tabs: START_TABS,
    cards: [
      {
        id: "card-enterprise",
        source: ANCHORING,
        lane: "pricing",
        quote: {
          exact: "The enterprise tier is an anchor, not a product.",
          prefix: "The enterprise tier is an anchor, not a product ",
          suffix: " Pages that listed a high-priced Enterprise",
        },
        messages: [
          {
            id: "msg-e1",
            author: "me",
            text: "This is the argument for keeping Enterprise visible even though almost nobody buys it. Slide 3.",
            at: now - 2 * DAY,
          },
        ],
        createdAt: now - 2 * DAY,
        offers: [],
      },
      {
        id: "card-discount",
        source: BENCHMARK,
        lane: "pricing",
        quote: {
          exact: "Median first-year discount on annual contracts: 17%, down from 22% in 2025.",
          prefix: "Headline numbers ",
          suffix: " Share of deals with any discount",
        },
        messages: [
          {
            id: "msg-d1",
            author: "me",
            text: "How deep are typical SaaS discounts in 2026, and is that falling?",
            at: now - 2 * DAY - HOUR,
            asked: "claude",
            sent: "(sample)",
          },
          {
            id: "msg-d2",
            author: "claude",
            text: "Typical first-year discounts on annual contracts are about 17% this year, down from 22%. Fewer deals get any discount at all (58%, from 66%). So yes: discounts are getting shallower and rarer.",
            at: now - 2 * DAY - HOUR,
          },
        ],
        createdAt: now - 2 * DAY - HOUR,
        offers: [],
      },
    ],
    notes,
    brief: [
      {
        id: "b1",
        section: "about",
        text: "I'm a developer and a marketing researcher at a small software company.",
        at: now - 20 * DAY,
      },
      {
        id: "b2",
        section: "about",
        text: "I prefer short answers, with a table when comparing things.",
        at: now - 20 * DAY,
      },
      {
        id: "b3",
        section: "about",
        text: "I have ADHD. Give me one next step, not a list of ten.",
        at: now - 20 * DAY,
      },
      {
        id: "b4",
        section: "people",
        text: "Maya Chen owns pricing and signs off on the Q1 deck.",
        at: now - 15 * DAY,
      },
      {
        id: "b5",
        section: "people",
        text: "Dev Patel runs the data warehouse; ask him for cohort queries.",
        at: now - 15 * DAY,
      },
      {
        id: "b6",
        section: "people",
        text: "Sam leads backend and reviews auth changes.",
        at: now - 12 * DAY,
      },
      {
        id: "b7",
        section: "projects",
        text: "Q1 pricing deck: due Dec 18, for the leadership offsite.",
        at: now - 9 * DAY,
      },
      {
        id: "b8",
        section: "projects",
        text: "Auth migration: move sessions to signed tokens before the January release.",
        at: now - 9 * DAY,
      },
      { id: "b9", section: "glossary", text: "NRR: net revenue retention.", at: now - 30 * DAY },
      { id: "b10", section: "glossary", text: "PQL: product-qualified lead.", at: now - 30 * DAY },
      {
        id: "b11",
        section: "decisions",
        text: "Annual billing is the default on the pricing page.",
        at: now - 8 * DAY,
        from: "Pricing research",
      },
      {
        id: "b12",
        section: "decisions",
        text: "Refresh tokens rotate on every use.",
        at: now - 2 * DAY,
        from: "RFC 014",
      },
    ],
    tasks: [
      {
        id: "t1",
        title: "Send Maya the pricing deck outline",
        to: "Maya",
        due: "Today",
        lane: "pricing",
        done: false,
        at: now - DAY,
        mustToday: true,
        firstStep: "Open the deck and type the title of slide one",
      },
      {
        id: "t2",
        title: "Renew the docs domain (it expires tonight)",
        due: "Today",
        done: false,
        at: now - 3 * DAY,
        mustToday: true,
        firstStep: "Open the registrar's renewal email",
      },
      {
        id: "t3",
        title: "Reply to Sam's review of RFC 014",
        to: "Sam",
        due: "Today",
        lane: "auth",
        done: false,
        at: now - DAY,
        source: RFC,
        firstStep: "Read Sam's comment at the bottom of the RFC",
      },
      {
        id: "t4",
        title: "Pull churn numbers by first discount",
        due: "Tomorrow",
        lane: "pricing",
        done: false,
        at: now - 2 * DAY,
      },
      {
        id: "t5",
        title: "Book the venue call for the offsite",
        due: "Fri",
        done: false,
        at: now - 4 * DAY,
      },
      {
        id: "t6",
        title: "Fix the flaky login test",
        due: "Next week",
        lane: "auth",
        done: false,
        at: now - 5 * DAY,
        source: ISSUE,
      },
      {
        id: "t7",
        title: "Finish the launch post's second section",
        due: "Mon",
        lane: "launch",
        done: false,
        at: now - 2 * DAY,
      },
    ],
    parked: [
      {
        id: "park-launch",
        lane: "launch",
        note: "Read the competitor launch posts for tone before writing section two",
        at: now - DAY - 3 * HOUR,
        tabs: [
          {
            id: "tab-parked-launch",
            lane: "launch",
            source: LAUNCH,
            kind: "doc",
            read: 0.2,
          },
        ],
      },
    ],
    trail: [
      {
        at: now - 2 * DAY,
        lane: "pricing",
        did: "Noted on the anchoring article",
        source: ANCHORING,
      },
      {
        at: now - DAY,
        lane: "auth",
        did: "Read Sam's review of RFC 014",
        source: RFC,
      },
      {
        at: now - 50 * MIN,
        lane: "pricing",
        did: "Opened the discounting benchmark",
        source: BENCHMARK,
      },
      {
        at: now - 35 * MIN,
        lane: "pricing",
        did: "Read the anchoring article to “Discounting erodes the anchor”",
        source: ANCHORING,
      },
    ],
    plays: PLAYS,
    muted: [],
  };
}
