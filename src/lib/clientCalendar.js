import { addDays } from "./dates";
import { MAX_PER_DAY, isRest } from "./programs";

// ─── Calendar helpers for a client's dated plan ─────────────────────────────────
// The calendar shows `weeks` rows starting on a Monday (windowStart). Row/column numbers are
// derived from the session's date; nothing is stored in that form.

const DAY_MS = 86400000;
const dayDiff = (a, b) =>
  Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / DAY_MS);

export const dateAt = (windowStart, week, weekday) =>
  addDays(windowStart, (week - 1) * 7 + weekday);

// Sessions inside the window, as { id, week (1-based), weekday (0 = Mon), title, blocks, date }
export function toCalSessions(workouts, windowStart, weeks) {
  const out = [];
  workouts.forEach((w) => {
    const d = dayDiff(windowStart, w.date);
    if (d < 0 || d >= weeks * 7) return;
    out.push({
      id: w.id,
      week: Math.floor(d / 7) + 1,
      weekday: d % 7,
      title: w.title || "",
      blocks: w.blocks || [],
      date: w.date,
      ...(isRest(w) ? { rest: true, restNote: w.restNote || "" } : {}),
    });
  });
  return out;
}

// What copying sources onto later weeks would create. Days that already hold MAX_PER_DAY
// sessions (counting earlier copies in the same plan) are skipped, never overwritten.
// weekOffsets: how many weeks later each copy goes, e.g. [1] or [1, 2, 3].
export function planCopies(existing, sources, weekOffsets) {
  const taken = {};
  existing.forEach((w) => (taken[w.date] = (taken[w.date] || 0) + (isRest(w) ? MAX_PER_DAY : 1)));
  const ordered = [...sources].sort((a, b) => a.date.localeCompare(b.date));
  const creates = [];
  let skipped = 0;
  weekOffsets.forEach((n) => {
    ordered.forEach((src) => {
      const date = addDays(src.date, n * 7);
      // a rest day needs an empty day; a session needs a day that is neither full nor a rest day
      if (isRest(src) ? (taken[date] || 0) > 0 : (taken[date] || 0) >= MAX_PER_DAY) {
        skipped++;
        return;
      }
      taken[date] = (taken[date] || 0) + (isRest(src) ? MAX_PER_DAY : 1);
      creates.push({ date, source: src });
    });
  });
  return { creates, skipped };
}
