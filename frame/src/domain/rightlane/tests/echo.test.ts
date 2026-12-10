import { describe, expect, it } from "vitest";
import { echoes } from "../echo";
import { ARTICLE, BENCHMARK, data, NOW } from "./fixtures";

describe("echoes", () => {
  it("leads with the person's own note on the same page", () => {
    const found = echoes(
      { url: BENCHMARK.url, title: BENCHMARK.title, text: "", lane: "pricing" },
      data(),
      NOW,
    );
    expect(found[0]).toMatchObject({
      id: "card-discount",
      kind: "comment",
      reason: "Your note on this page",
    });
  });

  it("says why each item is shown", () => {
    const found = echoes(
      { url: ARTICLE.url, title: "Pricing", text: "How deep do discounts go?", lane: "pricing" },
      data(),
      NOW,
    );
    const analyst = found.find((item) => item.id === "note-analyst");
    expect(analyst?.reason).toBe("Mentions “discount” · Pricing research");
  });

  it("stays silent when nothing relates, and forgets what was muted", () => {
    const quiet = echoes(
      { title: "Gardening", text: "Tomatoes and basil", lane: "auth" },
      data(),
      NOW,
    );
    expect(quiet).toEqual([]);

    const records = data();
    records.muted.push("card-discount");
    const found = echoes(
      { url: BENCHMARK.url, title: BENCHMARK.title, text: "", lane: "pricing" },
      records,
      NOW,
    );
    expect(found.some((item) => item.id === "card-discount")).toBe(false);
  });
});
