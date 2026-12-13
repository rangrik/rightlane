// Right Lane: `/` commands for the blocks this fork adds to notes.
import type { Editor } from "@tiptap/core";
import type { IconSvgElement } from "@hugeicons/svelte";
import Alert01Icon from "@hugeicons/core-free-icons/Alert01Icon";
import BulbIcon from "@hugeicons/core-free-icons/BulbIcon";
import FileAddIcon from "@hugeicons/core-free-icons/FileAddIcon";
import HighlighterIcon from "@hugeicons/core-free-icons/HighlighterIcon";
import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
import Table01Icon from "@hugeicons/core-free-icons/Table01Icon";
import * as m from "$shared/i18n/messages";
import { insertTable } from "./editor";

export type ExtraCommand = {
  id: string;
  label: () => string;
  icon: IconSvgElement;
  hint?: string;
  aliases: string[];
  run: (editor: Editor, actions: { page: () => void }) => boolean;
};

function callout(kind: string) {
  return (editor: Editor) => {
    if (editor.isActive("callout")) return editor.chain().focus().lift("callout").run();
    return editor.chain().focus().wrapIn("callout", { kind }).run();
  };
}

const EXTRA_COMMANDS: ExtraCommand[] = [
  {
    id: "page",
    label: m.rightlane_note_page,
    icon: FileAddIcon,
    aliases: ["page", "subpage", "new note", "child"],
    run: (_editor, actions) => {
      actions.page();
      return true;
    },
  },
  {
    id: "table",
    label: m.rightlane_note_table,
    icon: Table01Icon,
    aliases: ["table", "grid", "columns"],
    run: (editor) => insertTable(editor),
  },
  {
    id: "callout-note",
    label: m.rightlane_note_callout_note,
    icon: InformationCircleIcon,
    aliases: ["callout", "note", "info", "aside"],
    run: callout("note"),
  },
  {
    id: "callout-tip",
    label: m.rightlane_note_callout_tip,
    icon: BulbIcon,
    aliases: ["callout", "tip", "idea", "hint"],
    run: callout("tip"),
  },
  {
    id: "callout-warning",
    label: m.rightlane_note_callout_warning,
    icon: Alert01Icon,
    aliases: ["callout", "warning", "caution", "danger"],
    run: callout("warning"),
  },
  {
    id: "highlight",
    label: m.rightlane_note_highlight,
    icon: HighlighterIcon,
    aliases: ["highlight", "mark", "marker"],
    run: (editor) => editor.chain().focus().toggleMark("highlight").run(),
  },
];

/** Extra commands a `/` query answers to, best match first. */
export function extraCommandsFor(query: string): ExtraCommand[] {
  const words = query.trim().toLowerCase();
  if (!words) return EXTRA_COMMANDS.filter((command) => command.id !== "highlight");
  const score = (command: ExtraCommand) => {
    const names = [command.label().toLowerCase(), ...command.aliases];
    if (names.some((name) => name.startsWith(words))) return 2;
    if (names.some((name) => name.includes(words))) return 1;
    return 0;
  };
  return EXTRA_COMMANDS.map((command) => ({ command, score: score(command) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.command);
}
