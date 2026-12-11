// Right Lane: the picker with the Claude and ChatGPT plan models the
// subscription bridge serves (rightlane/README.md). Screenshots land in
// target/look/plan-picker.
import "$styles/global.css";
import { afterEach, test, vi } from "vitest";
import { render } from "vitest-browser-svelte";
import { expect } from "vitest";
import { page } from "vitest/browser";
import type { AccountV1, WorkModelEntry, WorkModelsV1 } from "$shared/ipc/bindings";
import { preferences } from "$domain/preferences";
import { PROFILE, entry, models } from "$shared/testing/work-models";
import ModelPickerStage from "./ModelPickerStage.svelte";

const native = vi.hoisted(() => ({ view: null as unknown as WorkModelsV1 }));

vi.mock("$shared/ipc/bindings", async () => {
  const { mockBindings } = await import("$shared/testing/bindings");
  return mockBindings({
    workModels: vi.fn(async () => native.view),
    workModelsReady: vi.fn(async (profile: string) => ({
      version: 1,
      profile,
      ready: true,
      missing_roles: [],
      fault: null,
    })),
    settingGet: async () => null,
    settingSet: async () => ({ accepted: true, operation_id: null }),
    // Right Lane has no account: the account reads as unavailable.
    accountGet: vi.fn(async () => ({
      account: null as unknown as AccountV1,
      fault: null,
      retry_after: null,
    })),
  });
});

const shots = "../../../../../target/look/plan-picker";
const settle = (ms = 450) => new Promise((done) => setTimeout(done, ms));

/** What the bridge lists, as Work reads a custom server's models. */
function plan(id: string, name = id, context = 128_000): WorkModelEntry {
  return entry("compatible", id, name, false, ["lead", "light"], {
    context_window: context,
    max_output: 16_384,
    supports: {
      tools: true,
      vision: false,
      prompt_cache: false,
      reasoning: false,
      native_search: false,
    },
    price: { input: 0, cached_input: 0, output: 0 },
  });
}

/** As Work lists them, sorted by name. */
const PLANS: [string, string, number?][] = [
  ["claude-plan/fable", "Claude Fable", 200_000],
  ["claude-plan/haiku", "Claude Haiku", 200_000],
  ["claude-plan/opus", "Claude Opus", 200_000],
  ["claude-plan/sonnet", "Claude Sonnet", 200_000],
  ["chatgpt-plan/gpt-6-astra", "GPT-6 Astra"],
  ["chatgpt-plan/gpt-6-sol", "GPT-6 Sol"],
  ["chatgpt-plan/gpt-6.1-sol", "GPT-6.1 Sol"],
  ["chatgpt-plan/gpt-6.1-terra", "GPT-6.1 Terra"],
  ["chatgpt-plan/gpt-6.2-astra", "GPT-6.2 Astra", 400_000],
  ["chatgpt-plan/gpt-6.2-sol", "GPT-6.2 Sol"],
];

afterEach(() => preferences.dispose());

test("the plan models", { timeout: 60_000 }, async () => {
  await page.viewport(1100, 760);
  const base = models({ keys: { compatible: "valid" }, base: "http://127.0.0.1:47821/v1" });
  base.entries = PLANS.map(([id, name, context]) => plan(id, name, context));
  base.effective.lead = "compatible/claude-plan/fable";
  base.efforts = [];
  base.effort = null;
  native.view = base;
  await preferences.init();
  const screen = await render(ModelPickerStage, { profile: PROFILE });
  await settle();
  await screen.getByRole("button", { name: /Model: Claude Fable/u }).click();
  // The plans under their own headings, Claude's first, most capable first.
  const claude = page.getByRole("group", { name: "Claude subscription" });
  const chatgpt = page.getByRole("group", { name: "ChatGPT subscription" });
  const names = async (group: typeof claude) =>
    (await group.getByRole("option").all()).map((row) => row.element().textContent?.trim());
  expect(await names(claude)).toEqual([
    "Claude Fable",
    "Claude Opus",
    "Claude Sonnet",
    "Claude Haiku",
  ]);
  expect((await names(chatgpt))[0]).toBe("GPT-6.2 Astra");
  // The card says where the model runs, never a speed it cannot know.
  await expect.element(page.getByText("Claude plan · 200K context")).toBeVisible();
  await expect.element(page.getByText("Fast and light")).not.toBeInTheDocument();
  // The fixed-effort note sits beside the model, not over its tile.
  const pace = page.getByText("Its own pace").element().getBoundingClientRect();
  const who = page.getByText("Claude plan · 200K context").element().getBoundingClientRect();
  expect(pace.left).toBeGreaterThanOrEqual(who.right);
  for (const theme of ["dark", "light"]) {
    document.documentElement.dataset.theme = theme;
    await settle();
    await page.screenshot({ path: `${shots}/open-${theme}.png` });
  }
});
