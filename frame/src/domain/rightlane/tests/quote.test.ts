import { describe, expect, it } from "vitest";
import { anchorAt, locate } from "../quote";

const TEXT =
  "Customers anchor on the first price. Discounts erode the anchor. Later, customers anchor on the first price again.";

describe("quote anchors", () => {
  it("finds a passage again by its text", () => {
    const start = TEXT.indexOf("Discounts erode");
    const anchor = anchorAt(TEXT, start, start + "Discounts erode the anchor.".length);
    expect(anchor?.exact).toBe("Discounts erode the anchor.");
    expect(anchor && locate(anchor, TEXT)).toEqual({ start, end: start + anchor!.exact.length });
  });

  it("tells a repeated passage apart by its surroundings", () => {
    const second = TEXT.lastIndexOf("customers anchor on the first price");
    const anchor = anchorAt(TEXT, second, second + "customers anchor on the first price".length);
    expect(anchor && locate(anchor, TEXT)?.start).toBe(second);
  });

  it("squashes whitespace, and says when the passage is gone", () => {
    const anchor = anchorAt("one   two\n three", 0, 16);
    expect(anchor?.exact).toBe("one two three");
    expect(anchor && locate(anchor, "one two three")).toEqual({ start: 0, end: 13 });
    expect(anchor && locate(anchor, "something else entirely")).toBeNull();
    expect(anchorAt(TEXT, 5, 5)).toBeNull();
  });
});
