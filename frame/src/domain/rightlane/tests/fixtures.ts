import type { RightLaneData, SourceRef } from "../types";

export const NOW = Date.UTC(2026, 11, 10, 22, 0);
const MIN = 60_000;
const DAY = 24 * 60 * MIN;

export const ARTICLE: SourceRef = {
  url: "https://pricing.example/anchoring",
  title: "Why the first price wins",
  host: "pricing.example",
};

export const BENCHMARK: SourceRef = {
  url: "https://benchmarks.example/discounting",
  title: "SaaS discounting benchmark",
  host: "benchmarks.example",
};

/** A small, fixed Bank: one lane's worth of records. */
export function data(): RightLaneData {
  return {
    lanes: [
      {
        id: "pricing",
        name: "Pricing research",
        hue: "lemon",
        next: "Pull three quotes into the deck",
      },
      { id: "auth", name: "Auth migration", hue: "sky", next: "" },
    ],
    tabs: [
      { id: "tab-a", lane: "pricing", source: ARTICLE, kind: "article", read: 0.4 },
      { id: "tab-b", lane: "pricing", source: BENCHMARK, kind: "article", read: 1 },
    ],
    cards: [
      {
        id: "card-discount",
        source: BENCHMARK,
        lane: "pricing",
        quote: { exact: "Median discount: 17%", prefix: "", suffix: "" },
        createdAt: NOW - 2 * DAY,
        offers: [],
        messages: [
          {
            id: "m1",
            author: "me",
            text: "How deep are typical SaaS discounts in 2026, and is that falling?",
            at: NOW - 2 * DAY,
            asked: "claude",
          },
          { id: "m2", author: "claude", text: "About 17%, down from 22%.", at: NOW - 2 * DAY },
        ],
      },
    ],
    notes: [
      {
        id: "note-analyst",
        folder: "sources",
        title: "Analyst report on discounting",
        body: "Vendors with public prices discount less.",
        at: NOW - 5 * DAY,
        lane: "pricing",
      },
    ],
    brief: [
      {
        id: "b-about",
        section: "about",
        text: "I have ADHD. Give me one next step.",
        at: NOW - 30 * DAY,
      },
      {
        id: "b-maya",
        section: "people",
        text: "Maya owns pricing and the Q1 deck.",
        at: NOW - 30 * DAY,
      },
      { id: "b-sam", section: "people", text: "Sam reviews auth changes.", at: NOW - 30 * DAY },
      {
        id: "b-annual",
        section: "decisions",
        text: "Annual billing is the default on the pricing page.",
        at: NOW - 8 * DAY,
      },
    ],
    tasks: [
      { id: "t-later", title: "Book the offsite venue", done: false, at: NOW - DAY },
      { id: "t-due", title: "Renew the docs domain", due: "Today", done: false, at: NOW - DAY },
      {
        id: "t-must",
        title: "Send Maya the outline",
        to: "Maya",
        mustToday: true,
        done: false,
        at: NOW - DAY,
      },
      { id: "t-done", title: "Old thing", done: true, at: NOW - 3 * DAY },
    ],
    parked: [],
    trail: [{ at: NOW - 30 * MIN, lane: "pricing", did: "Read the benchmark", source: BENCHMARK }],
    plays: [],
    muted: [],
  };
}
