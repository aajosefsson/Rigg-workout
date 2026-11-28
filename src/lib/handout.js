import { SET_SHORT, blockSets, exercisesOf, perSetVarsOf, singleVarsOf } from "./resultFields";

// ─── HAND-OUT: turns a session (title + blocks) into what a printed sheet shows ───
// Pure, so it can be tested. The first line of a block's description is its headline;
// the other lines are notes. Exercises become cards; per-set variables become input boxes.
export const IMAGE_SLOT = "Bild";

const linesOf = (text) =>
  String(text || "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

export function buildHandout(session) {
  const blocks = (session?.blocks || []).map((b) => {
    const lines = linesOf(b.description);
    const per = perSetVarsOf(b);
    const sets = per.length ? blockSets(b) : 1;
    const exercises = exercisesOf(b);
    return {
      name: b.name,
      headline: lines[0] || `Block ${b.name}`,
      notes: lines.slice(1),
      exercises,
      sets,
      setBoxes: per.map((v) => SET_SHORT[v] || v),
      // asked once per block ("Rounds", "Time" ...). "Comment" is what the notes box is for
      singles: singleVarsOf(b).filter((v) => v !== "Comment"),
    };
  });
  return { title: String(session?.title || "").trim(), blocks };
}

// How many exercise cards fit on a row: wide cards when each has set boxes, narrow ones otherwise
export const columnsFor = (count, hasBoxes) => Math.max(1, Math.min(count, hasBoxes ? 3 : 4));
