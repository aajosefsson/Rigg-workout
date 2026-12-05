import {
  entryKey,
  exercisesOf,
  formatCell,
  isDetailed,
  orphanEntries,
  perSetVarsOf,
  setNumbers,
  singleVarsOf,
} from "./resultFields";
import { normName, parseNum, round1 } from "./progress";

// The number we compare from one session to the next: weight if it is logged, otherwise reps
export const primaryVar = (per) =>
  per.includes("Weight (kg)") ? "Weight (kg)" : per.includes("Reps") ? "Reps" : null;
export const unitOf = (v) => (v === "Weight (kg)" ? "kg" : v === "Reps" ? "reps" : "");

// Looks up what a person logged for an exercise last time (before `currentDate`).
// Returns lookup(exerciseName, varName) -> { values: { [setNo]: number }, date } | null
export const makePrevLookup = (workouts, currentId, currentDate) => {
  const earlier = workouts
    .filter((w) => w.id !== currentId && w.date < currentDate && w.results)
    .sort((a, b) => b.date.localeCompare(a.date));
  return (name, v) => {
    const key = normName(name);
    for (const w of earlier) {
      for (const b of w.blocks || []) {
        const idx = exercisesOf(b).findIndex((e) => normName(e) === key);
        const res = w.results[b.name];
        if (idx < 0 || !res || !perSetVarsOf(b).includes(v)) continue;
        const values = {};
        setNumbers(b).forEach((sn) => {
          const n = parseNum(res[entryKey(v, sn, idx + 1)]);
          if (n !== null) values[sn || 1] = n;
        });
        if (Object.keys(values).length) return { values, date: w.date };
      }
    }
    return null;
  };
};

// Turns one block's logged results into something easy to show:
// sets per exercise (with last time's value and the change), the loose fields and the comment.
export const buildResultView = (block, get, all, lookup) => {
  const per = perSetVarsOf(block);
  const metric = primaryVar(per);
  const exs = exercisesOf(block);
  const groupDefs = exs.length
    ? exs.map((name, i) => ({ name, no: i + 1 }))
    : per.length || isDetailed(block)
      ? [{ name: "", no: 0 }]
      : [];
  const sets = setNumbers(block);
  const stats = { top: null, logged: 0, total: 0, up: 0, compared: 0, prevDate: "" };

  const groups = groupDefs.map((g) => {
    const prev = metric && g.name && lookup ? lookup(g.name, metric) : null;
    if (prev && prev.date > stats.prevDate) stats.prevDate = prev.date;
    return {
      name: g.name,
      sets: sets.map((sn) => {
        const text = formatCell(per, sn, g.no, get);
        const value = metric ? parseNum(get(entryKey(metric, sn, g.no))) : null;
        const was = prev ? (prev.values[sn || 1] ?? null) : null;
        const delta = value !== null && was !== null ? round1(value - was) : null;
        stats.total++;
        if (text) stats.logged++;
        if (metric === "Weight (kg)" && value !== null)
          stats.top = stats.top === null ? value : Math.max(stats.top, value);
        if (delta !== null) {
          stats.compared++;
          if (delta > 0) stats.up++;
        }
        return { no: sn, text, value, was, delta };
      }),
    };
  });

  const singles = [];
  let comment = "";
  singleVarsOf(block).forEach((v) => {
    const val = String(get(v) ?? "").trim();
    if (!val) return;
    if (v === "Comment") comment = val;
    else singles.push({ label: v, value: val });
  });

  const orphans = orphanEntries(block, all);
  const empty =
    !stats.logged && !singles.length && !comment && !orphans.length;
  return { groups, metric, unit: unitOf(metric), singles, comment, orphans, stats, empty };
};
