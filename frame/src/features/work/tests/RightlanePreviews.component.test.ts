import "$styles/global.css";
import { expect, test, vi } from "vitest";
import { render } from "vitest-browser-svelte";
import { page } from "vitest/browser";
import MediaCard from "../components/cards/MediaCard.svelte";
import TabCard from "../components/cards/TabCard.svelte";
import type { CanvasItem } from "../lib/canvas-model";
import type { MediaAssetV1 } from "$domain/resources";

const native = vi.hoisted(() => ({ workTabPreview: vi.fn(), mediaPreview: vi.fn() }));
vi.mock("$shared/ipc/rightlane", () => ({ rightlane: native }));

// A 1×1 white JPEG.
const jpeg =
  "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=";
const profile = "01ARZ3NDEKTSV4RRFFQ69G5FAV";
const pdf: MediaAssetV1 = {
  version: 1,
  kind: "pdf",
  mime: "application/pdf",
  bytes: 4096,
  digest: "d".repeat(64),
  name: "report.pdf",
  origin: { kind: "imported" },
};

function tabItem(tab: string): CanvasItem {
  return {
    id: `e-${tab}`,
    type: "tab",
    title: "Deploy to production",
    kind: "Tab",
    detail: "https://docs.example.com",
    status: "",
    rightlane: { tab },
  };
}

test("a tab card leads with its page once the capture arrives, and its mark until then", async () => {
  await page.viewport(600, 400);
  native.workTabPreview.mockResolvedValueOnce(null).mockResolvedValue(jpeg);
  const screen = await render(TabCard, { item: tabItem("t-live"), selected: false });
  // The plate stands first: never a blank box.
  expect(screen.container.querySelector(".preview")).not.toBeNull();
  expect(screen.container.querySelector(".preview img")).toBeNull();
  // A miss is asked again shortly, since asking queued the capture.
  await expect
    .poll(() => screen.container.querySelector(".preview img")?.getAttribute("src"), {
      timeout: 3000,
    })
    .toBe(jpeg);
  expect(native.workTabPreview).toHaveBeenCalledWith("t-live");
  await screen.unmount();
});

test("a link card without a tab stays as it was", async () => {
  native.workTabPreview.mockClear();
  const item: CanvasItem = { ...tabItem("x"), type: "link" };
  delete item.rightlane;
  const screen = await render(TabCard, { item, selected: false });
  expect(screen.container.querySelector(".preview")).toBeNull();
  expect(native.workTabPreview).not.toHaveBeenCalled();
  await screen.unmount();
});

test("a PDF card shows its first page and a Markdown card its first lines", async () => {
  await page.viewport(600, 400);
  native.mediaPreview.mockResolvedValueOnce({ kind: "picture", src: jpeg });
  const item: CanvasItem = {
    id: "m-pdf",
    type: "media",
    title: "report.pdf",
    kind: "PDF",
    detail: "application/pdf",
    status: "",
    media: { profile, asset: pdf },
    rightlane: { resource: "r-pdf" },
  };
  const card = await render(MediaCard, { item, selected: false });
  await expect
    .poll(() => card.container.querySelector(".sheet img")?.getAttribute("src"))
    .toBe(jpeg);
  expect(native.mediaPreview).toHaveBeenCalledWith(profile, "r-pdf");
  await card.unmount();

  native.mediaPreview.mockResolvedValueOnce({ kind: "text", text: "# Plan\n\n- Book **train**" });
  const md = await render(MediaCard, {
    item: {
      ...item,
      id: "m-md",
      title: "plan.md",
      media: {
        profile,
        asset: {
          ...pdf,
          kind: "file",
          mime: "application/octet-stream",
          name: "plan.md",
          digest: "e".repeat(64),
        },
      },
      rightlane: { resource: "r-md" },
    },
    selected: false,
  });
  await expect.element(md.getByText("Plan", { exact: true })).toBeVisible();
  await expect.element(md.getByText("Book train")).toBeVisible();
  await md.unmount();
});

test("a file with no preview stands on a plate with its type, or keeps the card's own body", async () => {
  native.mediaPreview.mockResolvedValue(null);
  const item: CanvasItem = {
    id: "m-bin",
    type: "media",
    title: "archive.zip",
    kind: "File",
    detail: "application/octet-stream",
    status: "",
    media: {
      profile,
      asset: {
        ...pdf,
        kind: "file",
        mime: "application/octet-stream",
        name: "archive.zip",
        digest: "f".repeat(64),
      },
    },
    rightlane: { resource: "r-bin" },
  };
  const card = await render(MediaCard, { item, selected: false });
  await expect.element(card.getByText("ZIP", { exact: true })).toBeVisible();
  await card.unmount();
  const bare = await render(MediaCard, {
    item: {
      ...item,
      title: "blob",
      media: { profile, asset: { ...item.media!.asset, name: "blob" } },
    },
    selected: false,
  });
  await expect.element(bare.getByText("application/octet-stream")).toBeVisible();
  await bare.unmount();
});
