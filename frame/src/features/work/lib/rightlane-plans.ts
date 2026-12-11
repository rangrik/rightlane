// Right Lane: the Claude and ChatGPT plan models the subscription bridge
// serves as a custom server (see rightlane/README.md). Kept in its own file so
// the picker's upstream files only call in here.
import { contextSize } from "$domain/ai";
import type { WorkModelEntry, WorkModelProvider } from "$shared/ipc/bindings";
import * as m from "$shared/i18n/messages";

export type Plan = {
  key: "claude" | "chatgpt";
  /** The heading over the plan's models. */
  label: string;
  /** The start of the card's line, short enough to sit beside the effort. */
  short: string;
  /** The mark drawn for the plan's models. */
  mark: WorkModelProvider;
};

const PLANS: readonly (Plan & { prefix: string })[] = [
  {
    key: "claude",
    prefix: "claude-plan/",
    label: "Claude subscription",
    short: "Claude plan",
    mark: "anthropic",
  },
  {
    key: "chatgpt",
    prefix: "chatgpt-plan/",
    label: "ChatGPT subscription",
    short: "ChatGPT plan",
    mark: "open_ai",
  },
];

/** The plan a model runs on, or null for any other model. */
export function planOf(entry: WorkModelEntry): Plan | null {
  if (entry.model.provider !== "compatible") return null;
  const plan = PLANS.find((row) => entry.model.model.startsWith(row.prefix));
  return plan ? { key: plan.key, label: plan.label, short: plan.short, mark: plan.mark } : null;
}

/** Claude's aliases, most capable first. */
const CLAUDE_ORDER = ["fable", "opus", "sonnet", "haiku"];

/** Newest version first, then by name; Claude by capability. */
function rank(a: WorkModelEntry, b: WorkModelEntry) {
  const slug = (entry: WorkModelEntry) =>
    entry.model.model.slice(entry.model.model.indexOf("/") + 1);
  const claude = (entry: WorkModelEntry) => {
    const at = CLAUDE_ORDER.indexOf(slug(entry));
    return at < 0 ? CLAUDE_ORDER.length : at;
  };
  const version = (entry: WorkModelEntry) =>
    Number.parseFloat(/\d+(?:\.\d+)?/u.exec(slug(entry))?.[0] ?? "0");
  return (
    claude(a) - claude(b) || version(b) - version(a) || a.display_name.localeCompare(b.display_name)
  );
}

export type PlanGroup<T> = { plan: Plan | null; items: T[] };

/**
 * A custom server's rows under a heading for each plan, Claude's first, and
 * any other model of the server after them without one. Rows of a server
 * that serves no plan model come back as they were, in one group.
 */
export function byPlan<T extends { entry: WorkModelEntry }>(items: readonly T[]): PlanGroup<T>[] {
  if (!items.some((item) => planOf(item.entry))) return [{ plan: null, items: [...items] }];
  const groups: PlanGroup<T>[] = PLANS.map((plan) => ({
    plan: { key: plan.key, label: plan.label, short: plan.short, mark: plan.mark },
    items: items
      .filter((item) => planOf(item.entry)?.key === plan.key)
      .sort((a, b) => rank(a.entry, b.entry)),
  }));
  groups.push({ plan: null, items: items.filter((item) => !planOf(item.entry)) });
  return groups.filter((group) => group.items.length);
}

/** The bridge's stand-in when a server gives no context, which says nothing true. */
const UNKNOWN_CONTEXT = 128_000;

/** The card's line for a plan model: the plan, then what it reads when known. */
export function planLine(entry: WorkModelEntry): string | null {
  const plan = planOf(entry);
  if (!plan) return null;
  const words = [plan.short];
  if (entry.context_window !== UNKNOWN_CONTEXT)
    words.push(m.model_context({ size: contextSize(entry.context_window) }));
  return words.join(" · ");
}
