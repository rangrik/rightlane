const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

function clock(at: number) {
  return new Date(at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

/** "just now", "12 min ago", "2:14 PM", "yesterday", "Mon", "Dec 3". */
export function ago(at: number, now: number) {
  const gap = now - at;
  if (gap < MIN) return "just now";
  if (gap < HOUR) return `${Math.round(gap / MIN)} min ago`;
  const then = new Date(at);
  const today = new Date(now);
  if (then.toDateString() === today.toDateString()) return clock(at);
  if (gap < 2 * DAY && new Date(now - DAY).toDateString() === then.toDateString())
    return "yesterday";
  if (gap < 6 * DAY) return then.toLocaleDateString("en-US", { weekday: "short" });
  return then.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** "12 min", "1 h 05 min". */
export function span(ms: number) {
  const minutes = Math.max(0, Math.round(ms / MIN));
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} min`;
}
