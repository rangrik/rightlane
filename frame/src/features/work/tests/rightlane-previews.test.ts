import { expect, test, vi } from "vitest";
import { defaultSize } from "../lib/canvas-model";
import { environmentItems } from "../lib/project-environment";
import {
  admitMediaPreview,
  admitPicture,
  isMarkdown,
  mediaPreview,
  tabPreview,
  textLines,
} from "../lib/rightlane-previews";
import type { TabView, WorkEnvironmentSnapshot } from "$shared/ipc/bindings";
import type { MediaAssetV1 } from "$domain/resources";

const native = vi.hoisted(() => ({ workTabPreview: vi.fn(), mediaPreview: vi.fn() }));
vi.mock("$shared/ipc/rightlane", () => ({ rightlane: native }));

const jpeg = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";

test("only a bounded base64 JPEG is admitted as a picture", () => {
  expect(admitPicture(jpeg)).toBe(jpeg);
  expect(admitPicture("data:image/svg+xml;base64,PHN2Zz4=")).toBeNull();
  expect(admitPicture("https://example.com/a.jpg")).toBeNull();
  expect(admitPicture(`data:image/jpeg;base64,${"A".repeat(500 * 1024)}`)).toBeNull();
  expect(admitPicture(42)).toBeNull();
});

test("a file preview is admitted only in its two shapes", () => {
  expect(admitMediaPreview({ kind: "picture", src: jpeg })).toEqual({ kind: "picture", src: jpeg });
  expect(admitMediaPreview({ kind: "picture", src: "javascript:1" })).toBeNull();
  expect(admitMediaPreview({ kind: "text", text: "# Hi" })).toEqual({ kind: "text", text: "# Hi" });
  expect(admitMediaPreview({ kind: "text", text: "  " })).toBeNull();
  expect(admitMediaPreview({ kind: "html", text: "<b>" })).toBeNull();
  expect(admitMediaPreview(null)).toBeNull();
});

test("Markdown reads as a page: headings, items and quotes keep weight, marks go", () => {
  const text = [
    "# Trip **plan**",
    "",
    "",
    "Book the [train](https://x.test) and `pack`.",
    "- [x] Passport",
    "2. Tickets",
    "> Leave early",
    "---",
    "```",
    "let a = 1;",
    "```",
    "",
  ].join("\n");
  expect(textLines(text, true)).toEqual([
    { kind: "heading", text: "Trip plan" },
    { kind: "blank", text: "" },
    { kind: "text", text: "Book the train and pack." },
    { kind: "item", text: "Passport" },
    { kind: "item", text: "Tickets" },
    { kind: "quote", text: "Leave early" },
    { kind: "code", text: "let a = 1;" },
  ]);
  // Plain text keeps every line as written.
  expect(textLines("# not a heading\n\nx", false)).toEqual([
    { kind: "text", text: "# not a heading" },
    { kind: "blank", text: "" },
    { kind: "text", text: "x" },
  ]);
  expect(textLines("a\n".repeat(100), false, 5)).toHaveLength(5);
  expect(isMarkdown("Notes.MD")).toBe(true);
  expect(isMarkdown("notes.txt")).toBe(false);
});

test("a tab's last picture is kept when a later ask misses", async () => {
  native.workTabPreview.mockResolvedValueOnce(jpeg).mockResolvedValueOnce(null);
  native.workTabPreview.mockRejectedValueOnce(new Error("busy"));
  expect(await tabPreview("tab-1")).toBe(jpeg);
  expect(await tabPreview("tab-1")).toBe(jpeg);
  expect(await tabPreview("tab-1")).toBe(jpeg);
  native.workTabPreview.mockResolvedValueOnce("not a picture");
  expect(await tabPreview("tab-2")).toBeNull();
});

test("a stored file is asked for once, and again only after a miss", async () => {
  native.mediaPreview.mockReset();
  native.mediaPreview.mockResolvedValueOnce(null).mockResolvedValue({ kind: "text", text: "hi" });
  expect(await mediaPreview("p", "r", "d1")).toBeNull();
  expect(await mediaPreview("p", "r", "d1")).toEqual({ kind: "text", text: "hi" });
  expect(await mediaPreview("p", "r", "d1")).toEqual({ kind: "text", text: "hi" });
  expect(native.mediaPreview).toHaveBeenCalledTimes(2);
  expect(native.mediaPreview).toHaveBeenLastCalledWith("p", "r");
});

test("tab and file cards carry what they preview, and a tab card makes room for its page", () => {
  const snapshot: WorkEnvironmentSnapshot = {
    version: 1,
    profile: "p",
    id: "env",
    space: "s",
    title: "T",
    revision: "2",
    lifecycle: "active",
    areas: [],
    view: { revision: "1", x: 0, y: 0, zoom_milli: 1000, placements: [] },
    elements: [
      { id: "e-tab", area: null, reference: { kind: "browser", tab: "t1" } },
      { id: "e-file", area: null, reference: { kind: "resource", resource: "r1" } },
    ],
  };
  const asset: MediaAssetV1 = {
    version: 1,
    kind: "pdf",
    mime: "application/pdf",
    bytes: 10,
    digest: "a".repeat(64),
    name: "spec.pdf",
    origin: { kind: "imported" },
  };
  const tab = {
    id: "t1",
    projection_revision: "0",
    title: "Docs",
    url: "https://docs.example.com/a",
    loading: false,
  } as TabView;
  const items = environmentItems(snapshot, [tab], [], new Map(), new Map([["r1", asset]]));
  const card = items.find((item) => item.id === "e-tab")!;
  expect(card.rightlane).toEqual({ tab: "t1" });
  expect(items.find((item) => item.id === "e-file")!.rightlane).toEqual({ resource: "r1" });
  expect(defaultSize(card).height).toBeGreaterThan(200);
});
