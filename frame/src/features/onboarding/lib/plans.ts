/**
 * Right Lane: the "Your Claude or ChatGPT plan" choice in onboarding. Work
 * reaches the person's plans through the subscription bridge, which serves
 * its models on Work's custom endpoint (see `crates/rightlane-bridge`).
 *
 * The text is English only and lives here rather than in the message
 * catalogs, so syncing upstream never meets a Right Lane string.
 */
import { commands, type WorkModelEntry_Deserialize } from "$shared/ipc/bindings";

export type PlanModel = WorkModelEntry_Deserialize;

/** The model ids the bridge hands out, by app. */
const CLAUDE = "claude-plan/";
const CODEX = "chatgpt-plan/";

export const PLAN_TEXT = {
  title: "Your Claude or ChatGPT plan",
  body: "Through Claude Code or Codex, signed in on this Mac. No keys, nothing extra to pay.",
  missing: "Install Claude Code or Codex and sign in. Then pick its model in Settings → AI.",
  claude: "Claude Code is ready",
  codex: "Codex is ready",
  both: "Claude Code and Codex are ready",
} as const;

const isPlan = (entry: PlanModel) =>
  entry.model.provider === "compatible" &&
  (entry.model.model.startsWith(CLAUDE) || entry.model.model.startsWith(CODEX));

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The plan models Work can use now. The bridge starts with the app and needs
 * a few seconds to find the apps, so an empty answer is asked again.
 */
export async function findPlans(
  profile: string,
  {
    tries = 8,
    wait = 2000,
    alive = () => true,
  }: { tries?: number; wait?: number; alive?: () => boolean } = {},
): Promise<PlanModel[]> {
  for (let attempt = 0; attempt < tries && alive(); attempt++) {
    const reply = await commands.workMoreModels(profile, "compatible").catch(() => null);
    const found = (reply?.entries ?? []).filter(isPlan);
    if (found.length) return found;
    if (attempt + 1 < tries) await sleep(wait);
  }
  return [];
}

/** Which apps are ready, for the card; null when none is. */
export function plansFound(entries: readonly PlanModel[]): string | null {
  const claude = entries.some((entry) => entry.model.model.startsWith(CLAUDE));
  const codex = entries.some((entry) => entry.model.model.startsWith(CODEX));
  if (claude && codex) return PLAN_TEXT.both;
  if (claude) return PLAN_TEXT.claude;
  if (codex) return PLAN_TEXT.codex;
  return null;
}

/** The model Work leads with: Claude's Opus first, then any Claude, then Codex's first. */
export function leadPlan(entries: readonly PlanModel[]): PlanModel | null {
  return (
    entries.find((entry) => entry.model.model === `${CLAUDE}opus`) ??
    entries.find((entry) => entry.model.model.startsWith(CLAUDE)) ??
    entries.find((entry) => entry.model.model.startsWith(CODEX)) ??
    null
  );
}
