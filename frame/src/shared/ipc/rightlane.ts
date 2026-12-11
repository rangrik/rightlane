/**
 * Right Lane's native commands. They sit beside the generated bindings, so
 * upstream's `bindings.ts` never changes; Rust registers them in
 * `desktop/src/media/rightlane_previews.rs`. See `rightlane/README.md`.
 */
import { invoke } from "@tauri-apps/api/core";

/** What a Work file card shows: a picture (`data:` JPEG) or a text file's first lines. */
export type RightlaneMediaPreview =
  { kind: "picture"; src: string } | { kind: "text"; text: string };

export const rightlane = {
  /** The newest capture of a tab at its current address, as a `data:` JPEG; queues a fresh one. */
  workTabPreview: (tab: string) => invoke<string | null>("rightlane_work_tab_preview", { tab }),
  /** A PDF's first page or a text file's first lines, from the profile's own media store. */
  mediaPreview: (expectedProfile: string, id: string) =>
    invoke<RightlaneMediaPreview | null>("rightlane_media_preview", { expectedProfile, id }),
};
