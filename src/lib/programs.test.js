import { describe, it, expect } from "vitest";
import {
  validateProgram,
  planAssignment,
  groupAssignments,
  cleanSession,
  sortedSessions,
  emptySession,
  emptyRestSession,
  isRest,
  cleanRestNote,
  trainingOnly,
} from "./programs";

const blk = { name: "A", description: "Squat 5x5", variables: ["Weight (kg)"] };
const sess = (week, weekday, extra = {}) => ({ id: `${week}${weekday}`, week, weekday, title: "", blocks: [blk], ...extra });

describe("programs", () => {
  it("validateProgram asks for a name, sessions, blocks and descriptions", () => {
    expect(validateProgram({ name: " ", sessions: [sess(1, 0)] })).toBe("Give the program a name.");
    expect(validateProgram({ name: "P", sessions: [] })).toBe("Add at least one session.");
    expect(validateProgram({ name: "P", sessions: [sess(1, 0, { blocks: [] })] })).toBe("Week 1 · Mon needs at least one block.");
    expect(
      validateProgram({ name: "P", sessions: [sess(2, 2, { blocks: [{ ...blk, description: " " }] })] }),
    ).toBe("Week 2 · Wed: every block needs a description.");
    expect(validateProgram({ name: "P", sessions: [sess(1, 0), sess(1, 2)] })).toBe("");
  });

  it("validateProgram refuses three sessions on one day", () => {
    const p = { name: "P", sessions: [sess(1, 0, { id: "a" }), sess(1, 0, { id: "b" }), sess(1, 0, { id: "c" })] };
    expect(validateProgram(p)).toBe("Week 1 · Mon has more than 2 sessions on the same day.");
  });

  it("sortedSessions orders by week then weekday", () => {
    const s = sortedSessions([sess(2, 0), sess(1, 4), sess(1, 1)]);
    expect(s.map((x) => x.id)).toEqual(["11", "14", "20"]);
  });

  it("planAssignment snaps to the Monday and places week/weekday", () => {
    // 2026-12-09 is a Wednesday -> Monday is 2026-12-07
    const plan = planAssignment({ sessions: [sess(1, 0), sess(1, 2), sess(2, 4)] }, "2026-12-09", []);
    expect(plan.monday).toBe("2026-12-07");
    expect(plan.items.map((i) => i.date)).toEqual(["2026-12-07", "2026-12-09", "2026-12-18"]);
    expect(plan.conflicts).toHaveLength(0);
    expect(plan.lastDate).toBe("2026-12-18");
  });

  it("planAssignment skips days that already hold two sessions", () => {
    const existing = [{ date: "2026-12-07" }, { date: "2026-12-07" }, { date: "2026-12-09" }];
    const plan = planAssignment(
      { sessions: [sess(1, 0), sess(1, 2, { id: "x" }), sess(1, 2, { id: "y" })] },
      "2026-12-07",
      existing,
    );
    expect(plan.conflicts.map((i) => i.date)).toEqual(["2026-12-07", "2026-12-09"]);
    expect(plan.ok).toHaveLength(1);
  });

  it("cleanSession trims text and keeps sets and exercises", () => {
    const c = cleanSession({ id: "a", week: 1, weekday: 0, title: " T ", blocks: [{ ...blk, description: " d ", sets: 3, exercises: [" Squat ", ""] }] });
    expect(c.title).toBe("T");
    expect(c.blocks[0]).toEqual({ name: "A", description: "d", variables: ["Weight (kg)"], sets: 3, exercises: ["Squat"] });
  });

  it("groupAssignments groups by assignment and counts sessions with results", () => {
    const ws = [
      { id: "1", date: "2026-12-14", assignmentId: "a1", programName: "P", results: { A: {} } },
      { id: "2", date: "2026-12-07", assignmentId: "a1", programName: "P" },
      { id: "3", date: "2026-12-08" },
      { id: "4", date: "2027-01-05", assignmentId: "a2", programName: "Q" },
    ];
    const g = groupAssignments(ws);
    expect(g.map((x) => x.assignmentId)).toEqual(["a2", "a1"]);
    expect(g[1].workouts.map((w) => w.id)).toEqual(["2", "1"]);
    expect(g[1]).toMatchObject({ firstDate: "2026-12-07", lastDate: "2026-12-14", withResults: 1 });
  });

  it("emptySession gives a ready block", () => {
    const s = emptySession(3, 4);
    expect(s).toMatchObject({ week: 3, weekday: 4 });
    expect(s.blocks).toHaveLength(1);
  });
});

describe("rest days", () => {
  const rest = (week, weekday, note = "") => ({ ...emptyRestSession(week, weekday), id: `r${week}${weekday}`, restNote: note });
  const program = (sessions) => ({ name: "P", sessions });
  it("makes a rest day with a note and no blocks", () => {
    const r = emptyRestSession(2, 3);
    expect(isRest(r)).toBe(true);
    expect(r.blocks).toEqual([]);
    expect(isRest(sess(1, 0))).toBe(false);
    expect(trainingOnly([r, sess(1, 0)]).length).toBe(1);
  });
  it("cleans the note and drops fields a rest day does not use", () => {
    const c = cleanSession({ ...rest(1, 1, "  Walk 30 min  "), blocks: [blk], extra: 1 });
    expect(c).toEqual({ id: "r11", week: 1, weekday: 1, title: "Rest day", blocks: [], rest: true, restNote: "Walk 30 min" });
    expect(cleanRestNote("x".repeat(900)).length).toBe(500);
  });
  it("lets a program have rest days but needs a training session", () => {
    expect(validateProgram(program([sess(1, 0), rest(1, 1)]))).toBe("");
    expect(validateProgram(program([rest(1, 1)])).includes("training session")).toBe(true);
  });
  it("does not allow a rest day to share its day", () => {
    expect(validateProgram(program([sess(1, 0), rest(1, 0)])).includes("rest day")).toBe(true);
  });
  it("assigns rest days to empty days only, and keeps sessions off rest days", () => {
    const prog = program([sess(1, 0), rest(1, 1), sess(1, 2)]);
    const plan = planAssignment(prog, "2026-12-07", [{ date: "2026-12-08", title: "x", blocks: [blk] }]);
    expect(plan.conflicts.map((c) => c.session.id)).toEqual(["r11"]);
    const plan2 = planAssignment(prog, "2026-12-07", [{ date: "2026-12-09", rest: true, blocks: [] }]);
    expect(plan2.conflicts.map((c) => c.session.id)).toEqual(["12"]);
  });
});
