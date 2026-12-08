import { addDays, getMondayOfWeek, DAYS } from "./dates";
import { blockSets, exercisesOf, restField } from "./resultFields";

// ─── Programs ───────────────────────────────────────────────────────────────────
// A program is a saved set of sessions, each placed on a week (1-based) and a weekday (0 = Mon).
// Assigning it to a client COPIES the sessions into the client's own plan, starting on a Monday.
// The copies are ordinary client sessions (they can be changed one by one) that remember which
// assignment they came from, so a whole assignment, or just some of its sessions, can be removed.
//
// programs/{id} = { orgId, name, description, sessions: [{ id, week, weekday, title, blocks }],
//                   createdBy, createdByName, createdAt, updatedAt }
// clientWorkouts get three extra fields: assignmentId, programId, programName

export const MAX_WEEKS = 12;
export const MAX_SESSIONS = 60;
export const MAX_PER_DAY = 2;

export const newId = () => Math.random().toString(36).slice(2, 10);

export const emptySession = (week = 1, weekday = 0) => ({
  id: newId(),
  week,
  weekday,
  title: "",
  blocks: [{ name: "A", description: "", variables: ["Rounds", "Weight (kg)"] }],
});

export const sessionLabel = (s) => `Week ${s.week} · ${DAYS[s.weekday]}`;

// Sessions in the order they are done
export const sortedSessions = (sessions) =>
  [...sessions].sort((a, b) => a.week - b.week || a.weekday - b.weekday);

// "" when the program can be saved, otherwise what to fix
export const validateProgram = (p) => {
  if (!String(p.name || "").trim()) return "Give the program a name.";
  if (!p.sessions.length) return "Add at least one session.";
  if (p.sessions.length > MAX_SESSIONS)
    return `A program can have at most ${MAX_SESSIONS} sessions.`;
  for (const s of sortedSessions(p.sessions)) {
    if (!s.blocks.length) return `${sessionLabel(s)} needs at least one block.`;
    if (s.blocks.some((b) => !String(b.description || "").trim()))
      return `${sessionLabel(s)}: every block needs a description.`;
  }
  const perDay = {};
  for (const s of p.sessions) {
    const k = `${s.week}-${s.weekday}`;
    perDay[k] = (perDay[k] || 0) + 1;
    if (perDay[k] > MAX_PER_DAY)
      return `${sessionLabel(s)} has more than ${MAX_PER_DAY} sessions on the same day.`;
  }
  return "";
};

// The cleaned copy of a session that is stored (in a program or in a client's plan)
export const cleanSession = (s) => ({
  id: s.id,
  week: s.week,
  weekday: s.weekday,
  title: String(s.title || "").trim(),
  blocks: s.blocks.map((b) => ({
    name: b.name,
    description: String(b.description || "").trim(),
    variables: b.variables || [],
    sets: blockSets(b),
    ...restField(b),
    exercises: exercisesOf(b),
  })),
});

// What assigning would do for one client. existing = the client's current sessions ({ date }).
// Sessions on a day that already holds MAX_PER_DAY sessions are skipped (and listed as conflicts).
export const planAssignment = (program, startDate, existing) => {
  const monday = getMondayOfWeek(startDate);
  const taken = {};
  existing.forEach((w) => (taken[w.date] = (taken[w.date] || 0) + 1));
  const items = sortedSessions(program.sessions).map((s) => {
    const date = addDays(monday, (s.week - 1) * 7 + s.weekday);
    const conflict = (taken[date] || 0) >= MAX_PER_DAY;
    if (!conflict) taken[date] = (taken[date] || 0) + 1;
    return { session: s, date, conflict };
  });
  return {
    monday,
    items,
    ok: items.filter((i) => !i.conflict),
    conflicts: items.filter((i) => i.conflict),
    lastDate: items.length ? items[items.length - 1].date : monday,
  };
};

// Groups a client's sessions by the assignment they came from, newest first
export const groupAssignments = (workouts) => {
  const map = new Map();
  workouts
    .filter((w) => w.assignmentId)
    .forEach((w) => {
      if (!map.has(w.assignmentId))
        map.set(w.assignmentId, {
          assignmentId: w.assignmentId,
          programId: w.programId || "",
          programName: w.programName || "Program",
          workouts: [],
        });
      map.get(w.assignmentId).workouts.push(w);
    });
  return [...map.values()]
    .map((g) => {
      const ws = [...g.workouts].sort((a, b) => a.date.localeCompare(b.date));
      return {
        ...g,
        workouts: ws,
        firstDate: ws[0].date,
        lastDate: ws[ws.length - 1].date,
        withResults: ws.filter((w) => w.results).length,
      };
    })
    .sort((a, b) => b.firstDate.localeCompare(a.firstDate));
};
