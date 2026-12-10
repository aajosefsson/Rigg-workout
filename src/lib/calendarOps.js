import { MAX_PER_DAY, MAX_SESSIONS, MAX_WEEKS, isRest, newId } from "./programs";

// ─── Calendar operations on a list of sessions ──────────────────────────────────
// Sessions have { id, week (1-based), weekday (0 = Mon), title, blocks }. Every function is pure:
// it returns a new list (or null when the change is not allowed) and never changes its input.

export const cellSessions = (sessions, week, weekday) =>
  sessions.filter((s) => s.week === week && s.weekday === weekday);

// Room for one more training session: fewer than MAX_PER_DAY, and no rest day (a rest day takes the whole day)
export const cellFree = (sessions, week, weekday, ignoreId) => {
  const others = cellSessions(sessions, week, weekday).filter((s) => s.id !== ignoreId);
  return others.length < MAX_PER_DAY && !others.some(isRest);
};

export const cellEmpty = (sessions, week, weekday, ignoreId) =>
  cellSessions(sessions, week, weekday).filter((s) => s.id !== ignoreId).length === 0;

// Whether this session (a rest day needs an empty day) may be placed on that day
export const canPlace = (sessions, week, weekday, s, ignoreId) =>
  isRest(s) ? cellEmpty(sessions, week, weekday, ignoreId) : cellFree(sessions, week, weekday, ignoreId);

// A deep copy with a new id, placed on week/weekday
export const cloneSession = (s, week = s.week, weekday = s.weekday) => ({
  ...s,
  id: newId(),
  week,
  weekday,
  blocks: s.blocks.map((b) => ({
    ...b,
    variables: [...(b.variables || [])],
    exercises: [...(b.exercises || [])],
  })),
});

// Moves one session. null when the target day is full or the position is outside the program.
export function moveSession(sessions, id, week, weekday) {
  const s = sessions.find((x) => x.id === id);
  if (!s || week < 1 || week > MAX_WEEKS || weekday < 0 || weekday > 6) return null;
  if (s.week === week && s.weekday === weekday) return sessions;
  if (!canPlace(sessions, week, weekday, s, id)) return null;
  return sessions.map((x) => (x.id === id ? { ...x, week, weekday } : x));
}

// Copies one session to another day. Returns { sessions, id } or null.
export function copySession(sessions, id, week, weekday) {
  const s = sessions.find((x) => x.id === id);
  if (!s || week < 1 || week > MAX_WEEKS || weekday < 0 || weekday > 6) return null;
  if (sessions.length >= MAX_SESSIONS || !canPlace(sessions, week, weekday, s)) return null;
  const copy = cloneSession(s, week, weekday);
  return { sessions: [...sessions, copy], id: copy.id };
}

// Copies every session of a week onto another week, replacing what was there.
export function copyWeek(sessions, from, to) {
  if (from === to || to < 1 || to > MAX_WEEKS) return null;
  const source = sessions.filter((s) => s.week === from);
  if (!source.length) return null;
  const kept = sessions.filter((s) => s.week !== to);
  const copies = source.map((s) => cloneSession(s, to, s.weekday));
  const next = [...kept, ...copies];
  return next.length > MAX_SESSIONS ? null : next;
}

// Repeats a week over all following weeks up to lastWeek (inclusive).
export function repeatWeek(sessions, from, lastWeek) {
  let cur = sessions;
  for (let w = from + 1; w <= Math.min(lastWeek, MAX_WEEKS); w++) {
    const next = copyWeek(cur, from, w);
    if (!next) return null;
    cur = next;
  }
  return cur === sessions ? null : cur;
}

export const removeSession = (sessions, id) => sessions.filter((s) => s.id !== id);

// How many weeks the calendar shows: at least `min`, at least the last week that has a session.
export const visibleWeeks = (sessions, min = 4) =>
  Math.min(MAX_WEEKS, Math.max(min, ...sessions.map((s) => s.week)));

export function weekStats(sessions, week) {
  const inWeek = sessions.filter((s) => s.week === week && !isRest(s)); // rest days are not training
  const days = new Set(inWeek.map((s) => s.weekday)).size;
  return { count: inWeek.length, days, noRest: days === 7 };
}

// The next/previous session in the order they are done (null at the ends)
export function neighbour(sessions, id, dir) {
  const order = [...sessions].sort((a, b) => a.week - b.week || a.weekday - b.weekday);
  const i = order.findIndex((s) => s.id === id);
  return i < 0 ? null : order[i + dir] || null;
}

// Arrow-key movement between days: the next day/week for a key, or null at the edges (rows run Mon–Sun, then the next week)
export function stepCell(week, weekday, key, weeks) {
  const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[key];
  if (!d) return null;
  const n = (week - 1) * 7 + weekday + d;
  if (n < 0 || n >= weeks * 7) return null;
  return { week: Math.floor(n / 7) + 1, weekday: n % 7 };
}
