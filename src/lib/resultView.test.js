import { describe, it, expect } from "vitest";
import { buildResultView, makePrevLookup } from "./resultView";

const block = {
  name: "B",
  variables: ["Weight (kg)", "Reps", "Comment"],
  sets: 3,
  exercises: ["Squat", "RDL"],
};
const now = {
  "Weight (kg)#1@1": "14",
  "Reps#1@1": "8",
  "Weight (kg)#2@1": "16",
  "Weight (kg)#3@1": "18",
  "Weight (kg)#1@2": "20",
  Comment: " tungt ",
  "Old key": "x",
};
const get = (k) => now[k];

describe("resultView", () => {
  it("builds sets per exercise, stats, comment and orphans", () => {
    const v = buildResultView(block, get, now, null);
    expect(v.metric).toBe("Weight (kg)");
    expect(v.groups).toHaveLength(2);
    expect(v.groups[0].sets[0]).toMatchObject({ no: 1, text: "14 kg · 8 reps", value: 14, was: null, delta: null });
    expect(v.groups[1].sets[1].text).toBe("");
    expect(v.stats).toMatchObject({ top: 20, logged: 4, total: 6, up: 0, compared: 0 });
    expect(v.comment).toBe("tungt");
    expect(v.orphans).toHaveLength(1);
    expect(v.empty).toBe(false);
  });

  it("compares with the last earlier session of the same exercise", () => {
    const earlierWorkout = {
      id: "w0",
      date: "2026-11-01",
      blocks: [{ name: "A", variables: ["Weight (kg)"], sets: 3, exercises: ["squat"] }],
      results: { A: { "Weight (kg)#1@1": "12", "Weight (kg)#2@1": "16", "Weight (kg)#3@1": "20" } },
    };
    const sameDay = { ...earlierWorkout, id: "w1", date: "2026-11-08" };
    const self = { ...earlierWorkout, id: "cur", date: "2026-11-08" };
    const lookup = makePrevLookup([earlierWorkout, sameDay, self], "cur", "2026-11-08");
    // sameDay is not "earlier" than the current date, so only w0 counts
    const v = buildResultView(block, get, now, lookup);
    expect(v.groups[0].sets.map((s) => s.delta)).toEqual([2, 0, -2]);
    expect(v.groups[0].sets[0].was).toBe(12);
    expect(v.stats).toMatchObject({ up: 1, compared: 3, prevDate: "2026-11-01" });
    expect(v.groups[1].sets[0].delta).toBeNull(); // RDL was never logged before
  });

  it("falls back to reps when no weight is logged, and handles blocks without exercises", () => {
    const b = { name: "C", variables: ["Reps", "Rounds"], sets: 2 };
    const g = (k) => ({ "Reps#1": "10", "Reps#2": "9", Rounds: "5" })[k];
    const v = buildResultView(b, g, {}, null);
    expect(v.metric).toBe("Reps");
    expect(v.groups).toHaveLength(1);
    expect(v.groups[0].name).toBe("");
    expect(v.groups[0].sets.map((s) => s.value)).toEqual([10, 9]);
    expect(v.singles).toEqual([{ label: "Rounds", value: "5" }]);
    expect(v.stats.top).toBeNull();
  });

  it("an empty result is flagged", () => {
    expect(buildResultView(block, () => undefined, {}, null).empty).toBe(true);
  });
});
