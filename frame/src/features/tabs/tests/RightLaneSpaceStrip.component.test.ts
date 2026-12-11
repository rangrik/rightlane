import { afterEach, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-svelte";
import "$styles/global.css";
import { emitNativeEvent } from "$shared/testing/native-events";
import { revision, spaceFixture } from "$shared/testing/fixtures";
import { tabs } from "$domain/tabs";
import RightLaneSpaceStrip from "../components/RightLaneSpaceStrip.svelte";
import * as requests from "../lib/space-requests.svelte";

const native = vi.hoisted(() => ({ switchTo: vi.fn() }));

vi.mock("$shared/ipc/bindings", async () => {
  const { mockBindings } = await import("$shared/testing/bindings");
  const ok = async () => ({ accepted: true, operation_id: null });
  return mockBindings({
    tabsBootstrap: async () => {},
    spacesSwitch: native.switchTo.mockImplementation(ok),
    keymapEntries: async () => [],
  });
});

const HOME = spaceFixture("home", "Home", { icon: { kind: "symbol", index: 2 }, color: 1 });
const STUDIO = spaceFixture("studio", "Studio", { icon: { kind: "emoji", text: "🎨" }, color: 4 });
const READING = spaceFixture("reading", "Reading", { color: 2 });

async function mount() {
  await page.viewport(320, 120);
  await tabs.init();
  emitNativeEvent("itemsChanged", {
    projection_revision: revision(500),
    profile: { id: "p", name: "Personal", kind: "default" },
    spaces: [HOME, STUDIO, READING],
    active_space_id: "home",
    nodes: [],
    tabs: [],
    active: null,
    split_group: null,
  });
  return render(RightLaneSpaceStrip);
}

afterEach(() => {
  tabs.dispose();
  requests.take();
  native.switchTo.mockClear();
});

test("the foot lists every space and marks the current one", async () => {
  const screen = await mount();
  const toolbar = screen.getByRole("toolbar", { name: "Spaces" });
  await expect.element(toolbar).toBeVisible();
  await expect
    .element(screen.getByRole("button", { name: "Home" }))
    .toHaveAttribute("aria-current", "true");
  await expect
    .element(screen.getByRole("button", { name: "Studio" }))
    .not.toHaveAttribute("aria-current");
  // A space without a mark shows its initial.
  await expect.element(screen.getByRole("button", { name: "Reading" })).toHaveTextContent("R");
});

test("a space in the foot switches to it; the current one stays put", async () => {
  const screen = await mount();
  await screen.getByRole("button", { name: "Home" }).click();
  expect(native.switchTo).not.toHaveBeenCalled();
  await screen.getByRole("button", { name: "Studio" }).click();
  expect(native.switchTo).toHaveBeenCalledTimes(1);
  expect(native.switchTo.mock.calls[0]).toContain("studio");
});

test("the foot's plus asks the switcher for a new space", async () => {
  const screen = await mount();
  await screen.getByRole("button", { name: "New Space" }).click();
  expect(requests.pending()?.kind).toBe("new");
});

test("the arrows move along the row with one tab stop", async () => {
  const screen = await mount();
  const home = screen.getByRole("button", { name: "Home" });
  await expect.element(home).toHaveAttribute("tabindex", "0");
  await expect
    .element(screen.getByRole("button", { name: "Studio" }))
    .toHaveAttribute("tabindex", "-1");
  (home.element() as HTMLElement).focus();
  await userEvent.keyboard("{ArrowRight}");
  await expect.element(screen.getByRole("button", { name: "Studio" })).toHaveFocus();
  await userEvent.keyboard("{End}");
  await expect.element(screen.getByRole("button", { name: "Reading" })).toHaveFocus();
});
