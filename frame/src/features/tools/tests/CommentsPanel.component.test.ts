import { expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-svelte";
import "$styles/global.css";
import primitives from "../../../styles/tokens/primitive.css?raw";
import tokens from "../../../styles/tokens.css?raw";
import browserCSS from "../../../styles/browser.css?raw";
import type { NoteCall } from "$shared/ipc/bindings";
import { notesTestServer } from "$shared/testing/notes/server";
import { resourceTestServer } from "$shared/testing/resources/server";
import CommentsHost from "./CommentsHost.svelte";

const native = vi.hoisted(() => ({
  notes: vi.fn(),
  resources: vi.fn(),
  selection: vi.fn(async (): Promise<string | null> => null),
  reveal: vi.fn(async () => true),
  tab: {
    id: "01J9ZQ3V6Q4M8Y2K7T5R1N0TAB",
    url: "https://example.com/guide/start#intro" as string | null,
    title: "A field guide",
  },
}));
vi.mock("$shared/ipc/bindings", async () => {
  const { mockBindings } = await import("$shared/testing/bindings");
  return mockBindings({
    noteCall: native.notes,
    resourceCall: native.resources,
    rightlaneCommentSelection: native.selection,
    rightlaneCommentReveal: native.reveal,
  });
});
vi.mock("$domain/tabs", () => ({
  tabs: { activeTab: () => native.tab, profile: () => null },
}));
vi.mock("$domain/surface", () => ({
  surface: { open: vi.fn(), currentPage: () => null },
}));
const style = document.createElement("style");
style.textContent = primitives + tokens.replace("@theme static", ":root") + browserCSS;
document.head.append(style);

const shot = (name: string) =>
  page.screenshot({ path: `../../../../../target/comments-qa/${name}.png` });

let profiles = 0;
function servers() {
  profiles++;
  const profile = `01J9ZQ3V6Q4M8Y2K7T5R1N0C${String(profiles).padStart(2, "0")}`;
  const notes = notesTestServer(profile, () => {});
  // The real index matches every word as a prefix; the fake matches one
  // string, so each word is tried on its own here.
  native.notes.mockImplementation(async (owner: string, call: NoteCall) => {
    if (call.kind !== "list" || !call.query.search.includes(" ")) return notes.call(owner, call);
    const words = call.query.search.toLowerCase().split(" ");
    const items = [...notes.notes.values()]
      .filter((note) => words.every((word) => note.markdown.toLowerCase().includes(word)))
      .map((note) => note.summary);
    return { profile: owner, response: { kind: "page", items, next: null } };
  });
  const resources = resourceTestServer(profile);
  native.resources.mockImplementation(resources.call);
  return { profile, notes, resources };
}

const PASSAGE = "Walk the ridge before noon, while the light is low.";

test("a passage selected on the page becomes a comment kept in a note", async () => {
  await page.viewport(800, 700);
  const { profile, notes } = servers();
  native.selection.mockResolvedValue(PASSAGE);
  const screen = await render(CommentsHost, { profile });

  await expect.element(screen.getByText("No comments on this page yet")).toBeVisible();
  await expect.element(screen.getByTitle(PASSAGE)).toBeVisible();
  expect(native.selection).toHaveBeenCalledWith(native.tab.id);
  await shot("composer-with-quote");

  const field = screen.getByRole("textbox", { name: "Add a comment…" });
  await field.fill("Worth trying on the first morning.");
  await userEvent.keyboard("{Meta>}{Enter}{/Meta}");

  await expect.element(screen.getByText("Worth trying on the first morning.")).toBeVisible();
  const [note] = [...notes.notes.values()];
  expect(note?.summary.title).toBe("Comments on A field guide");
  expect(note?.markdown).toContain("Source: <https://example.com/guide/start>");
  expect(note?.markdown).toContain(`> ${PASSAGE}\n\nWorth trying on the first morning.\n\n*`);
  // The composer is clear for the next one.
  await expect.element(field).toHaveValue("");

  // The passage goes back to the page.
  await screen.getByRole("button", { name: PASSAGE }).click();
  expect(native.reveal).toHaveBeenCalledWith(native.tab.id, PASSAGE);
  await shot("one-comment");

  // Deleting can be undone.
  await screen.getByRole("button", { name: "Delete" }).click();
  await expect.element(screen.getByText("Comment deleted")).toBeVisible();
  await screen.getByRole("button", { name: "Undo" }).click();
  await expect.element(screen.getByText("Worth trying on the first morning.")).toBeVisible();
  await expect.poll(() => [...notes.notes.values()][0]?.markdown).toContain(PASSAGE);
});

test("comments already on a page are found again by their source", async () => {
  await page.viewport(800, 700);
  const { profile, notes } = servers();
  native.selection.mockResolvedValue(null);
  notes.seed(
    "# Comments on Old title\n\nSource: <https://example.com/guide/start>\n\n---\n\n> Earlier passage\n\nEarlier thought\n\n*2026-12-01 09:00*\n\n---\n",
  );
  notes.seed(
    "# Comments on Elsewhere\n\nSource: <https://example.com/guide/start/more>\n\n---\n\nNot this page\n\n---\n",
  );
  const screen = await render(CommentsHost, { profile });
  await expect.element(screen.getByText("Earlier thought")).toBeVisible();
  expect(screen.container.textContent).not.toContain("Not this page");
});

test("several comments become one task, and a selection goes straight to a note", async () => {
  await page.viewport(800, 700);
  const { profile, notes, resources } = servers();
  native.selection.mockResolvedValue(null);
  notes.seed(
    "# Comments on A field guide\n\nSource: <https://example.com/guide/start>\n\n---\n\n> First passage\n\nBook the hut\n\n*2026-12-01 09:00*\n\n---\n\nPack a headlamp\n\n*2026-12-01 09:05*\n\n---\n",
  );
  const screen = await render(CommentsHost, { profile });
  await expect.element(screen.getByText("Pack a headlamp")).toBeVisible();

  await screen.getByRole("button", { name: "Select", exact: true }).click();
  await screen.getByRole("button", { name: "Select all" }).click();
  await expect.element(screen.getByText("2 selected")).toBeVisible();
  await shot("selecting");
  await screen.getByRole("toolbar").getByRole("button", { name: "Make task" }).click();
  await expect.element(screen.getByText("Task added to Inbox")).toBeVisible();
  const [task] = [...resources.records.values()];
  expect(task?.draft.title).toBe("Follow up: A field guide");
  const content = task?.draft.content;
  expect(content?.kind === "task" && content.description).toBe(
    "“First passage”\nBook the hut\n\nPack a headlamp",
  );
  expect(content?.kind === "task" && content.context).toEqual({
    url: "https://example.com/guide/start",
    title: "A field guide",
  });

  // A new selection, sent to the page's running highlights note.
  native.selection.mockResolvedValue("Huts fill by March.");
  const field = screen.getByRole("textbox", { name: "Add a comment…" });
  await field.click();
  await expect.element(screen.getByTitle("Huts fill by March.")).toBeVisible();
  await userEvent.keyboard("{Meta>}{Alt>}{Enter}{/Alt}{/Meta}");
  await expect.element(screen.getByText("Added to your highlights")).toBeVisible();
  const highlights = [...notes.notes.values()].find((note) =>
    note.summary.title.startsWith("Highlights from"),
  );
  expect(highlights?.markdown).toBe(
    "# Highlights from A field guide\n\nSource: <https://example.com/guide/start>\n\n> Huts fill by March.\n",
  );
});

test("pages that are not on the web have nothing to comment on", async () => {
  const { profile } = servers();
  native.tab.url = "zephium://newtab";
  try {
    const screen = await render(CommentsHost, { profile });
    await expect.element(screen.getByText("Nothing to comment on here")).toBeVisible();
    expect(screen.container.querySelector("textarea")).toBeNull();
  } finally {
    native.tab.url = "https://example.com/guide/start#intro";
  }
});
