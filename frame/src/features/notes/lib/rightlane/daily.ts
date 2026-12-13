// Right Lane: daily notes. Each day is a note titled with its ISO date
// (`2026-12-13`), so `[[2026-12-13]]` links to it from anywhere and the
// files sort by day in any other app.

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/u;

/** A local calendar date as `YYYY-MM-DD`. */
export function isoDay(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The date a daily note's title names, or `null` for any other title. */
export function dayOf(title: string | null | undefined): Date | null {
  const match = DAY.exec(title?.trim() ?? "");
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return isoDay(date) === title!.trim() ? date : null;
}

export function shiftDay(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** "Saturday, December 13, 2026", in the reader's language. */
export function longDay(date: Date): string {
  return date.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

/** What a new daily note starts with. */
export function dailyTemplate(day: string): string {
  return `# ${day}\n`;
}

type DailyHost = {
  resolveTargets(targets: string[]): Promise<Record<string, { id: string } | null>>;
  open(id: string): Promise<boolean>;
  create(markdown?: string): Promise<boolean>;
};

/** How far a step looks for a day that already has a note. */
const STEP_RANGE = 60;

/** The nearest day before or after `date` that has a note, or today when
 *  it lies that way first, so stepping never leaves an empty file behind.
 *  Null when there is nowhere to go. `today` is for tests. */
export async function stepDay(
  session: DailyHost,
  date: Date,
  direction: -1 | 1,
  today = new Date(),
): Promise<Date | null> {
  const now = isoDay(today);
  const ahead = direction > 0 ? isoDay(date) < now : isoDay(date) > now;
  const days = Array.from({ length: STEP_RANGE }, (_, index) =>
    shiftDay(date, direction * (index + 1)),
  );
  const found = await session.resolveTargets(days.map(isoDay));
  const near = days.find((day) => found[isoDay(day)] || isoDay(day) === now);
  return near ?? (ahead ? today : null);
}

/** Opens the note for `date`, making it first if there is none yet. */
export async function openDay(session: DailyHost, date: Date): Promise<boolean> {
  const day = isoDay(date);
  const found = (await session.resolveTargets([day]))[day];
  return found ? session.open(found.id) : session.create(dailyTemplate(day));
}
