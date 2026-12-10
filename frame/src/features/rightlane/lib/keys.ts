/**
 * Right Lane's keys. In the app these become entries in the command registry
 * (`crates/zephium-core/src/commands.rs`), where Catch is global; the
 * prototype listens inside its page. Option keeps them clear of the
 * browser's own Command shortcuts.
 */
export type RightLaneCommand = "catch" | "margin" | "park" | "rough" | "bank" | "ends";

interface Key {
  code: string;
  label: string[];
}

export const KEYS: Record<RightLaneCommand, Key> = {
  catch: { code: "Space", label: ["⌥", "Space"] },
  margin: { code: "KeyM", label: ["⌥", "M"] },
  park: { code: "KeyP", label: ["⌥", "P"] },
  rough: { code: "KeyR", label: ["⌥", "R"] },
  bank: { code: "KeyB", label: ["⌥", "B"] },
  ends: { code: "KeyL", label: ["⌥", "L"] },
};

/** The command an Option-key press asks for, if any. */
export function commandFor(event: KeyboardEvent): RightLaneCommand | null {
  if (!event.altKey || event.metaKey || event.ctrlKey) return null;
  for (const [command, key] of Object.entries(KEYS) as Array<[RightLaneCommand, Key]>) {
    if (event.code === key.code) return command;
  }
  return null;
}
