// Right Lane: the Notes page as a writing space (rightlane/README.md,
// "Notes"). Screenshots land in target/look/notes.
import { afterEach, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-svelte";
import "$styles/global.css";
import primitives from "../../../../styles/tokens/primitive.css?raw";
import tokens from "../../../../styles/tokens.css?raw";
import browserCSS from "../../../../styles/browser.css?raw";
import { notesTestServer } from "$shared/testing/notes/server";
import { emitNativeEvent } from "$shared/testing/native-events";
import { isoDay } from "../../lib/rightlane/daily";
import { notesLayout } from "../../lib/rightlane/layout.svelte";
import WideHost from "./WideHost.svelte";

const native = vi.hoisted(() => ({
  call: vi.fn(),
  open: vi.fn(),
  profile: "01J9ZQ3V6Q4M8Y2K7T5R1N0D00",
}));
vi.mock("$shared/ipc/bindings", async () => {
  const { mockBindings } = await import("$shared/testing/bindings");
  return mockBindings({ noteCall: native.call, browserOpenUrl: native.open });
});
const style = document.createElement("style");
style.textContent = primitives + tokens.replace("@theme static", ":root") + browserCSS;
document.head.append(style);
afterEach(() => {
  delete document.documentElement.dataset.theme;
  if (notesLayout.listHidden) notesLayout.toggle("listHidden");
  if (notesLayout.wide) notesLayout.toggle("wide");
  if (!notesLayout.outline) notesLayout.toggle("outline");
  localStorage.clear();
});

const shot = (name: string) =>
  page.screenshot({ path: `../../../../../../target/look/notes/${name}.png` });
/** The platform's command key, as the editor's `Mod` reads it. */
const MOD = /Mac/u.test(navigator.platform) ? "Meta" : "Control";
/** Waits until the caret sits in the note's body, below its title, so
 *  typing that follows lands there. */
const caretInBody = () =>
  expect
    .poll(() => {
      const node = getSelection()?.anchorNode;
      const element = node instanceof Element ? node : node?.parentElement;
      return Boolean(element?.closest(".note-document") && !element.closest("h1"));
    })
    .toBe(true);
const settle = (ms = 350) => new Promise((done) => setTimeout(done, ms));

const PLAN = `# Launch plan

Ship the ==notes page== people can live in. Tagged #launch and #q1.

> [!tip] Before you start
> Read the brief in [[Research notes]] first.

## Goals

- [ ] Full-page writing
- [x] Markdown files you own

## Timeline

| Week | Owner  | Status |
| :--- | :----- | -----: |
| 1    | Pranav | Draft  |
| 2    | Claude | Review |

## Risks

> [!warning]
> Big notes must stay fast.

### Open questions

Who reviews the copy?
`;

let profiles = 0;
async function setup() {
  profiles++;
  native.profile = `01J9ZQ3V6Q4M8Y2K7T5R1N0D${String(profiles).padStart(2, "0")}`;
  const server = notesTestServer(native.profile, (notes, reset, links) =>
    queueMicrotask(() =>
      emitNativeEvent("notesChanged", { profile: native.profile, notes, reset, links }),
    ),
  );
  native.call.mockImplementation(server.call);
  const now = Date.now();
  server.seed(PLAN, { modified_at: String(now) });
  server.seed("# Research notes\n\nInterviews and #launch numbers.\n", {
    modified_at: String(now - 3_600_000),
  });
  server.seed("# Weekly review\n\nWhat moved, what stalled.\n", {
    modified_at: String(now - 86_400_000),
  });
  const screen = await render(WideHost, { profile: native.profile });
  await expect.element(screen.getByText("Launch plan")).toBeVisible();
  return { screen, server };
}

async function openPlan(screen: Awaited<ReturnType<typeof setup>>["screen"]) {
  await screen.getByRole("option", { name: /^Launch plan/u }).click();
  const text = screen.getByRole("textbox", { name: "Note" });
  await expect.element(text.getByText("Before you start")).toBeVisible();
  await expect.element(text.getByText("Big notes must stay fast.")).toBeVisible();
  return text;
}

test("tables, callouts, highlights and tags render, with an outline", async () => {
  await page.viewport(1600, 900);
  document.documentElement.dataset.theme = "dark";
  const { screen } = await setup();
  const text = await openPlan(screen);
  expect(text.element().querySelector("table th")?.textContent).toBe("Week");
  expect(text.element().querySelector("[data-callout='tip']")).not.toBeNull();
  expect(text.element().querySelector("mark.note-highlight")?.textContent).toBe("notes page");
  await expect.poll(() => text.element().querySelectorAll(".note-tag").length).toBe(2);
  const outline = screen.getByRole("navigation", { name: "Outline" });
  await expect.element(outline.getByRole("button", { name: "Timeline" })).toBeVisible();
  await expect.element(screen.getByText(/· \d+ words$/u)).toBeVisible();
  await settle(450);
  await shot("page-dark");
  document.documentElement.dataset.theme = "light";
  await settle();
  await shot("page-light");
});

test("the list folds away for a full page, and comes back", async () => {
  await page.viewport(1600, 900);
  document.documentElement.dataset.theme = "dark";
  const { screen } = await setup();
  const text = await openPlan(screen);
  await text.getByText("Who reviews the copy?").click();
  await userEvent.keyboard(`{${MOD}>}\\{/${MOD}}`);
  await expect
    .poll(() => getComputedStyle(document.querySelector(".notes-column")!).display)
    .toBe("none");
  await settle();
  await shot("full-page-dark");
  // Wide text uses the room the list left.
  await screen.getByRole("button", { name: "Note actions" }).click();
  await screen.getByRole("menuitem", { name: "Full Width" }).click();
  await settle();
  await shot("full-width-dark");
  await screen.getByRole("button", { name: "Show note list" }).click();
  await expect.element(screen.getByRole("option", { name: /^Weekly review/u })).toBeVisible();
});

test("a heading folds its section", async () => {
  await page.viewport(1600, 900);
  const { screen } = await setup();
  const text = await openPlan(screen);
  const goals = text.getByRole("heading", { name: "Goals" });
  await goals.hover();
  const fold = goals.element().querySelector<HTMLElement>(".note-fold")!;
  fold.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
  await expect.element(text.getByText("Full-page writing")).not.toBeVisible();
  await expect.element(text.getByText("Week")).toBeVisible();
  goals
    .element()
    .querySelector<HTMLElement>(".note-fold")!
    .dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
  await expect.element(text.getByText("Full-page writing")).toBeVisible();
});

test("Tab and Enter grow a table, and edits are saved as Markdown", async () => {
  await page.viewport(1600, 900);
  document.documentElement.dataset.theme = "dark";
  const { screen, server } = await setup();
  const text = await openPlan(screen);
  await text.getByText("Review", { exact: true }).click();
  await userEvent.keyboard("{End}");
  await expect.element(screen.getByRole("toolbar", { name: "Table" })).toBeVisible();
  await settle(250);
  await shot("table-bar-dark");
  await userEvent.keyboard("{Tab}3{Tab}Fable{Tab}Ship");
  const plan = [...server.notes.values()].find((note) => note.summary.title === "Launch plan")!;
  await expect
    .poll(() => server.notes.get(plan.summary.id)?.markdown, { timeout: 4000 })
    .toContain("| 3    | Fable  |   Ship |");
  // The rest of the note is untouched.
  expect(server.notes.get(plan.summary.id)?.markdown).toContain(
    "> [!tip] Before you start\n> Read the brief in [[Research notes]] first.",
  );
});

test("/ offers a table and callouts", async () => {
  await page.viewport(1600, 900);
  const { screen, server } = await setup();
  const text = await openPlan(screen);
  await text.getByText("Who reviews the copy?").click();
  await userEvent.keyboard("{End}{Enter}/tab");
  await screen.getByRole("option", { name: "Table" }).click();
  await userEvent.keyboard("Name{Tab}Due");
  await userEvent.keyboard(`{${MOD}>}{Enter}{/${MOD}}/tip`);
  await screen.getByRole("option", { name: "Tip callout" }).click();
  await userEvent.keyboard("Keep it short.");
  const plan = [...server.notes.values()].find((note) => note.summary.title === "Launch plan")!;
  await expect
    .poll(() => server.notes.get(plan.summary.id)?.markdown, { timeout: 4000 })
    .toContain("> [!tip]\n> Keep it short.");
  expect(server.notes.get(plan.summary.id)?.markdown).toMatch(/\| Name +\| Due +\| +\|/u);
});

test("Alt-Shift-Up moves a block", async () => {
  await page.viewport(1600, 900);
  const { screen, server } = await setup();
  const text = await openPlan(screen);
  await text.getByText("Who reviews the copy?").click();
  await userEvent.keyboard("{Alt>}{Shift>}{ArrowUp}{/Shift}{/Alt}");
  const plan = [...server.notes.values()].find((note) => note.summary.title === "Launch plan")!;
  await expect
    .poll(() => server.notes.get(plan.summary.id)?.markdown, { timeout: 4000 })
    .toContain("Who reviews the copy?\n\n### Open questions");
});

test("a tag searches the notes that carry it", async () => {
  await page.viewport(1600, 900);
  const { screen } = await setup();
  const text = await openPlan(screen);
  await expect.poll(() => text.element().querySelectorAll(".note-tag").length).toBe(2);
  await page.elementLocator(text.element().querySelector("[data-tag='launch']")!).click();
  await expect.element(screen.getByRole("searchbox")).toHaveValue("#launch");
  await expect.element(screen.getByRole("option", { name: /^Research notes/u })).toBeVisible();
  await expect
    .element(screen.getByRole("option", { name: /^Weekly review/u }))
    .not.toBeInTheDocument();
});

test("Today opens today's note, and its date steps between days", async () => {
  await page.viewport(1600, 900);
  document.documentElement.dataset.theme = "dark";
  const { screen, server } = await setup();
  const earlier = new Date();
  earlier.setDate(earlier.getDate() - 3);
  server.seed(`# ${isoDay(earlier)}\n\nRetro notes.\n`);
  await screen.getByRole("button", { name: "Today", exact: true }).click();
  const day = isoDay(new Date());
  await expect.element(screen.getByRole("navigation", { name: "Daily note" })).toBeVisible();
  const text = screen.getByRole("textbox", { name: "Note" });
  await expect.element(text.getByRole("heading", { name: day })).toBeVisible();
  await caretInBody();
  await userEvent.keyboard("Standup at ten.");
  await expect
    .poll(() => [...server.notes.values()].find((note) => note.summary.title === day)?.markdown, {
      timeout: 4000,
    })
    .toContain("Standup at ten.");
  await settle();
  await shot("daily-dark");
  // Nothing lies after today, and the step back skips the empty days to the
  // nearest note, making none on the way.
  await expect.element(screen.getByRole("button", { name: "Next day" })).toBeDisabled();
  const notes = server.notes.size;
  await screen.getByRole("button", { name: "Previous day" }).click();
  await expect.element(text.getByText("Retro notes.")).toBeVisible();
  expect(server.notes.size).toBe(notes);
  await expect.element(screen.getByRole("button", { name: "Next day" })).toBeEnabled();
  // Back returns to today, and Forward comes back again.
  await screen.getByRole("button", { name: "Back", exact: true }).click();
  await expect.element(text.getByText("Standup at ten.")).toBeVisible();
  const forward = screen.getByRole("button", { name: "Forward", exact: true });
  await expect.element(forward).toBeEnabled();
  await forward.click();
  await expect.element(text.getByText("Retro notes.")).toBeVisible();
  await expect.element(forward).toBeDisabled();
});

test("Jump finds a note by typing", async () => {
  await page.viewport(1600, 900);
  document.documentElement.dataset.theme = "dark";
  const { screen } = await setup();
  await openPlan(screen);
  await screen.getByRole("button", { name: "Jump to a note" }).click();
  const dialog = screen.getByRole("dialog", { name: "Jump to a note" });
  await expect.element(dialog).toBeVisible();
  await userEvent.keyboard("weekly");
  await expect.element(dialog.getByRole("option", { name: /^Weekly review/u })).toBeVisible();
  await settle(200);
  await shot("jump-dark");
  await userEvent.keyboard("{Enter}");
  await expect.element(dialog).not.toBeInTheDocument();
  await expect
    .element(screen.getByRole("textbox", { name: "Note" }).getByText("What moved, what stalled."))
    .toBeVisible();
});

test("/page links a new note and opens it ready to write under its title", async () => {
  await page.viewport(1600, 900);
  const { screen, server } = await setup();
  const text = await openPlan(screen);
  await text.getByText("Who reviews the copy?").click();
  await userEvent.keyboard("{End}{Enter}/page");
  await screen.getByRole("option", { name: "New page" }).click();
  await userEvent.keyboard("Copy review");
  await screen.getByRole("option", { name: "Create “Copy review”" }).click();
  await expect.element(text.getByRole("heading", { name: "Copy review" })).toBeVisible();
  await caretInBody();
  await userEvent.keyboard("Ask Sam.");
  await expect
    .poll(
      () =>
        [...server.notes.values()].find((note) => note.summary.title === "Copy review")?.markdown,
      { timeout: 4000 },
    )
    .toMatch(/^# Copy review\n\nAsk Sam\.\n+$/u);
  const plan = [...server.notes.values()].find((note) => note.summary.title === "Launch plan")!;
  expect(plan.markdown).toContain("[[Copy review]]");
});

test("each outline jump scrolls its heading to the top of a long note", async () => {
  await page.viewport(1600, 900);
  const { screen, server } = await setup();
  const filler = Array.from({ length: 14 }, (_, index) => `Line ${index} of the part.`).join(
    "\n\n",
  );
  const parts = ["One", "Two", "Three", "Four"];
  server.seed(
    `# Long read\n\n${parts.map((part) => `## Part ${part}\n\n${filler}`).join("\n\n")}\n`,
  );
  await screen.getByRole("searchbox").fill("Long read");
  await screen.getByRole("option", { name: /^Long read/u }).click();
  const outline = screen.getByRole("navigation", { name: "Outline" });
  const view = document.querySelector<HTMLElement>(".stage-scroll")!;
  for (const part of ["Three", "One", "Four", "Two"]) {
    await outline.getByRole("button", { name: `Part ${part}` }).click();
    const heading = screen
      .getByRole("textbox", { name: "Note" })
      .getByRole("heading", { name: `Part ${part}` })
      .element();
    await expect
      .poll(() => heading.getBoundingClientRect().top - view.getBoundingClientRect().top, {
        timeout: 3000,
      })
      .toBeGreaterThan(0);
    await expect
      .poll(() => heading.getBoundingClientRect().top - view.getBoundingClientRect().top, {
        timeout: 3000,
      })
      .toBeLessThan(80);
    const node = getSelection()?.anchorNode;
    expect((node instanceof Element ? node : node?.parentElement)?.closest("h2")).toBe(heading);
  }
});
