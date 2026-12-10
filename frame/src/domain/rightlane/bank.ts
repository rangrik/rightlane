import type { BankNote, BriefEntry, MarginCard, Play, RightLaneData } from "./types";
import { engineName } from "./names";

const DAY = 86_400_000;

function day(at: number) {
  return new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** A source note's file name: its title, made safe for a folder. */
export function fileName(title: string) {
  return `${title
    .replace(/[\\/:*?"<>|#^[\]]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim()
    .slice(0, 80)}.md`;
}

/**
 * One source's comments as the Markdown file the Bank keeps for it: front
 * matter, then each quote with its thread. This is the file format, not a
 * view of it, so Zephium's notes search and backlinks read it as is.
 */
function sourceMarkdown(cards: readonly MarginCard[], laneName?: string): string {
  const first = cards[0];
  if (!first) return "";
  const lines = [
    "---",
    `source: ${first.source.url}`,
    `title: ${first.source.title}`,
    ...(laneName ? [`lane: ${laneName}`] : []),
    `first_seen: ${new Date(Math.min(...cards.map((card) => card.createdAt))).toISOString().slice(0, 10)}`,
    "---",
    `# ${first.source.title}`,
    "",
  ];
  for (const card of [...cards].sort((a, b) => a.createdAt - b.createdAt)) {
    lines.push(card.quote ? `> ${card.quote.exact}` : "_On the whole page_", "");
    for (const message of card.messages) {
      if (message.streaming || message.failure) continue;
      const who =
        message.author === "me"
          ? message.asked
            ? `Me to ${engineName(message.asked)}`
            : "Me"
          : engineName(message.author);
      lines.push(`**${who}**, ${day(message.at)}: ${message.text}`, "");
    }
  }
  return lines.join("\n").trimEnd() + "\n";
}

const SECTIONS: Array<[BriefEntry["section"], string]> = [
  ["about", "About me"],
  ["people", "People"],
  ["projects", "Projects"],
  ["glossary", "Glossary"],
  ["decisions", "Decisions"],
];

function briefMarkdown(
  entries: readonly BriefEntry[],
  section: BriefEntry["section"],
  title: string,
) {
  const items = entries.filter((entry) => entry.section === section);
  return `# ${title}\n\n${items
    .map((entry) =>
      section === "decisions"
        ? `- **${day(entry.at)}**: ${entry.text}${entry.from ? ` _(${entry.from})_` : ""}`
        : `- ${entry.text}`,
    )
    .join("\n")}\n`;
}

function playMarkdown(play: Play) {
  return `---\nname: ${play.name}\nreads: ${play.reads}\n---\n${play.prompt}\n`;
}

/**
 * Every note in the Bank, including the ones written for the person: source
 * notes from Margin cards, the Brief's files and the Plays. Newest first.
 */
export function bankNotes(data: RightLaneData, now: number): BankNote[] {
  const notes: BankNote[] = [...data.notes];
  const bySource = new Map<string, MarginCard[]>();
  for (const card of data.cards) {
    // Desk threads are about a note already in the Bank, not a page.
    if (card.source.url.startsWith("bank:")) continue;
    const list = bySource.get(card.source.url) ?? [];
    list.push(card);
    bySource.set(card.source.url, list);
  }
  for (const [url, cards] of bySource) {
    const first = cards[0];
    if (!first) continue;
    notes.push({
      id: `source:${url}`,
      folder: "sources",
      title: first.source.title,
      body: sourceMarkdown(cards, data.lanes.find((lane) => lane.id === first.lane)?.name),
      at: Math.max(
        ...cards.flatMap((card) => card.messages.map((message) => message.at)),
        first.createdAt,
      ),
      lane: first.lane,
      source: first.source,
    });
  }
  for (const [section, title] of SECTIONS) {
    const items = data.brief.filter((entry) => entry.section === section);
    notes.push({
      id: `brief:${section}`,
      folder: "me",
      title,
      body: briefMarkdown(data.brief, section, title),
      at: items.length ? Math.max(...items.map((entry) => entry.at)) : now - 30 * DAY,
    });
  }
  for (const play of data.plays) {
    notes.push({
      id: `play:${play.id}`,
      folder: "plays",
      title: play.name,
      body: playMarkdown(play),
      at: now - 30 * DAY,
    });
  }
  return notes.sort((a, b) => b.at - a.at);
}
