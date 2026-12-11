import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WorkMoreModelsV1 } from "$shared/ipc/bindings";

const replies = vi.hoisted(() => ({ queue: [] as Array<WorkMoreModelsV1 | Error> }));
vi.mock("$shared/ipc/bindings", () => ({
  commands: {
    workMoreModels: async () => {
      const next = replies.queue.shift() ?? { provider: "compatible", entries: [], fault: null };
      if (next instanceof Error) throw next;
      return next;
    },
  },
}));

import { findPlans, leadPlan, plansFound, PLAN_TEXT, type PlanModel } from "../lib/plans";

const entry = (model: string, provider = "compatible"): PlanModel =>
  ({
    id: `${provider}/${model}`,
    model: { provider, wire: "chat_completions", model },
  }) as PlanModel;
const reply = (...entries: PlanModel[]) =>
  ({ provider: "compatible", entries, fault: null }) as WorkMoreModelsV1;

beforeEach(() => (replies.queue = []));

describe("findPlans", () => {
  it("keeps only the bridge's plan models", async () => {
    replies.queue.push(
      reply(
        entry("claude-plan/opus"),
        entry("llama3"),
        entry("chatgpt-plan/gpt-x"),
        entry("claude-plan/x", "anthropic"),
      ),
    );
    const found = await findPlans("p", { tries: 1 });
    expect(found.map((e) => e.model.model)).toEqual(["claude-plan/opus", "chatgpt-plan/gpt-x"]);
  });

  it("asks again while the bridge is starting", async () => {
    replies.queue.push(
      new Error("not set yet"),
      reply(entry("llama3")),
      reply(entry("chatgpt-plan/gpt-x")),
    );
    const found = await findPlans("p", { tries: 3, wait: 1 });
    expect(found.map((e) => e.model.model)).toEqual(["chatgpt-plan/gpt-x"]);
  });

  it("gives up empty, and stops when the step goes away", async () => {
    expect(await findPlans("p", { tries: 2, wait: 1 })).toEqual([]);
    replies.queue.push(reply(entry("claude-plan/opus")));
    expect(await findPlans("p", { tries: 2, wait: 1, alive: () => false })).toEqual([]);
  });
});

describe("plansFound and leadPlan", () => {
  it("names the ready apps and leads with Opus", () => {
    const claude = [entry("claude-plan/sonnet"), entry("claude-plan/opus")];
    const codex = [entry("chatgpt-plan/gpt-a"), entry("chatgpt-plan/gpt-b")];
    expect(plansFound([])).toBeNull();
    expect(plansFound(claude)).toBe(PLAN_TEXT.claude);
    expect(plansFound(codex)).toBe(PLAN_TEXT.codex);
    expect(plansFound([...codex, ...claude])).toBe(PLAN_TEXT.both);
    expect(leadPlan([...codex, ...claude])?.model.model).toBe("claude-plan/opus");
    expect(leadPlan([...codex, entry("claude-plan/haiku")])?.model.model).toBe("claude-plan/haiku");
    expect(leadPlan(codex)?.model.model).toBe("chatgpt-plan/gpt-a");
    expect(leadPlan([])).toBeNull();
  });
});
