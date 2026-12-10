import { describe, expect, it } from "vitest";
import { bankNotes, fileName } from "../bank";
import { BENCHMARK, data, NOW } from "./fixtures";

describe("bankNotes", () => {
  it("writes one Markdown file per page the person marked up", () => {
    const source = bankNotes(data(), NOW).find((note) => note.id === `source:${BENCHMARK.url}`);
    expect(source?.folder).toBe("sources");
    expect(source?.body).toContain(`source: ${BENCHMARK.url}`);
    expect(source?.body).toContain("> Median discount: 17%");
    expect(source?.body).toContain("**Me to Claude**");
    expect(source?.body).toContain("About 17%, down from 22%.");
  });

  it("keeps Desk threads out of Sources, and the Brief in Me", () => {
    const records = data();
    records.cards.push({
      id: "desk",
      source: { url: "bank:note-analyst", title: "Analyst report on discounting", host: "Bank" },
      lane: "pricing",
      quote: null,
      messages: [],
      createdAt: NOW,
      offers: [],
    });
    const notes = bankNotes(records, NOW);
    expect(notes.some((note) => note.id === "source:bank:note-analyst")).toBe(false);
    expect(notes.find((note) => note.id === "brief:people")?.body).toContain("Maya owns pricing");
  });

  it("names files safely", () => {
    expect(fileName('Why the first price wins: "anchoring" / B2B?')).not.toMatch(/[/:"?]/u);
  });
});
