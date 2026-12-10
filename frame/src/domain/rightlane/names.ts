import type { Engine, EngineChoice } from "./types";

export function engineName(engine: Engine | "me" | EngineChoice): string {
  return engine === "claude"
    ? "Claude"
    : engine === "chatgpt"
      ? "ChatGPT"
      : engine === "both"
        ? "Claude and ChatGPT"
        : "Me";
}
