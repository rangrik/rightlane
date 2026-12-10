import { describe, expect, it } from "vitest";
import { commandFor } from "../lib/keys";

const press = (code: string, extra: Partial<KeyboardEvent> = {}) =>
  ({ code, altKey: true, metaKey: false, ctrlKey: false, ...extra }) as KeyboardEvent;

describe("commandFor", () => {
  it("maps Option keys by their physical key", () => {
    expect(commandFor(press("Space"))).toBe("catch");
    expect(commandFor(press("KeyM"))).toBe("margin");
    expect(commandFor(press("KeyL"))).toBe("ends");
  });

  it("leaves the browser's own shortcuts alone", () => {
    expect(commandFor(press("KeyM", { altKey: false }))).toBeNull();
    expect(commandFor(press("KeyM", { metaKey: true }))).toBeNull();
    expect(commandFor(press("KeyZ"))).toBeNull();
  });
});
