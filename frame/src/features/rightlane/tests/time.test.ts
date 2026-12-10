import { describe, expect, it } from "vitest";
import { ago, span } from "../lib/time";

const NOW = new Date(2026, 11, 10, 15, 0).getTime();

describe("time words", () => {
  it("says how long ago, in words", () => {
    expect(ago(NOW - 20_000, NOW)).toBe("just now");
    expect(ago(NOW - 12 * 60_000, NOW)).toBe("12 min ago");
    expect(ago(new Date(2026, 11, 9, 9, 0).getTime(), NOW)).toBe("yesterday");
  });

  it("says how long a break was", () => {
    expect(span(20 * 60_000)).toBe("20 min");
    expect(span(65 * 60_000)).toBe("1 h 05 min");
  });
});
