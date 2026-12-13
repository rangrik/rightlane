import { expect, test, vi } from "vitest";
import { render } from "vitest-browser-svelte";
import Comments from "../components/Comments.svelte";

const page = vi.hoisted(() => {
  let answer: (text: string | null) => void = () => {};
  const selection = new Promise<string | null>((resolve) => (answer = resolve));
  return { selection, answer };
});

vi.mock("$domain/tabs", () => ({
  tabs: { activeTab: () => ({ id: "tab", url: "https://example.com/", title: "Example" }) },
}));
vi.mock("$shared/ipc/bindings", async () => {
  const { mockBindings } = await import("$shared/testing/bindings");
  return mockBindings({ rightlaneCommentSelection: () => page.selection });
});

// macOS drops a page's selection once the composer takes focus.
test("the composer waits for the page's selection before taking focus", async () => {
  const screen = await render(Comments, { profile: "profile" });
  const field = screen.getByRole("textbox");
  await expect.element(field).toBeVisible();
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(document.activeElement).not.toBe(field.element());

  page.answer("chosen words");
  await expect.element(screen.getByText("chosen words")).toBeVisible();
  await expect.element(field).toHaveFocus();
});
