// Right Lane: the highlight in the formatting bar, after Zephium's marks.
import HighlighterIcon from "@hugeicons/core-free-icons/HighlighterIcon";
import * as m from "$shared/i18n/messages";
import { shortcutHint } from "../platform";
import type { InlineStyle } from "../editor/marks";

export const HIGHLIGHT: InlineStyle = {
  id: "highlight",
  label: m.rightlane_note_highlight,
  icon: HighlighterIcon,
  hint: shortcutHint("CmdOrCtrl+Alt+Y"),
  toggle: (editor) => editor.chain().focus().toggleMark("highlight").run(),
};
