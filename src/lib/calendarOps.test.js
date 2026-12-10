import { describe, it, expect } from "vitest";
import {
  canPlace,
  cellEmpty,
  cellFree,
  cellSessions,
  copySession,
  copyWeek,
  moveSession,
  neighbour,
  removeSession,
  repeatWeek,
  stepCell,
  visibleWeeks,
  weekStats,
} from "./calendarOps";

const mk = (id, week, weekday) => ({
  id,
  week,
  weekday,
  title: id,
  blocks: [{ name: "A", description: "x", variables: ["Rounds"], exercises: [] }],
});

describe("calendarOps", () => {
  it("moves a session and refuses a full day", () => {
    const s = [mk("a", 1, 0), mk("b", 1, 1), mk("c", 1, 1)];
    expect(moveSession(s, "a", 2, 3).find((x) => x.id === "a").week).toBe(2);
    expect(moveSession(s, "a", 1, 1)).toBeNull();
    expect(moveSession(s, "a", 1, 0)).toBe(s);
    expect(moveSession(s, "a", 13, 0)).toBeNull();
  });
  it("copies a session as a deep copy with a new id", () => {
    const s = [mk("a", 1, 0)];
    const r = copySession(s, "a", 2, 2);
    expect(r.sessions).toHaveLength(2);
    const c = r.sessions.find((x) => x.id === r.id);
    expect(c.id === "a").toBe(false);
    expect(c.week).toBe(2);
    c.blocks[0].variables.push("Weight (kg)");
    expect(s[0].blocks[0].variables).toHaveLength(1);
    expect(copySession([mk("a", 1, 0), mk("b", 2, 2), mk("c", 2, 2)], "a", 2, 2)).toBeNull();
  });
  it("copies a week and replaces the target week", () => {
    const s = [mk("a", 1, 0), mk("b", 1, 2), mk("z", 2, 5)];
    const r = copyWeek(s, 1, 2);
    expect(cellSessions(r, 2, 5)).toHaveLength(0);
    expect(r.filter((x) => x.week === 2)).toHaveLength(2);
    expect(r.filter((x) => x.week === 1)).toHaveLength(2);
    expect(copyWeek(s, 3, 4)).toBeNull();
    expect(copyWeek(s, 1, 1)).toBeNull();
  });
  it("repeats a week over later weeks", () => {
    const r = repeatWeek([mk("a", 1, 0)], 1, 4);
    expect(r.filter((x) => x.weekday === 0).map((x) => x.week).sort()).toEqual([1, 2, 3, 4]);
    expect(repeatWeek([mk("a", 4, 0)], 4, 4)).toBeNull();
  });
  it("counts weeks, days and neighbours", () => {
    const s = [mk("a", 1, 0), mk("b", 1, 0), mk("c", 6, 2)];
    expect(visibleWeeks(s)).toBe(6);
    expect(visibleWeeks([])).toBe(4);
    expect(weekStats(s, 1)).toEqual({ count: 2, days: 1, noRest: false });
    expect(cellFree(s, 1, 0)).toBe(false);
    expect(neighbour(s, "b", 1).id).toBe("c");
    expect(neighbour(s, "a", -1)).toBeNull();
    expect(removeSession(s, "a")).toHaveLength(2);
  });
});

describe("stepCell", () => {
  it("moves between days and weeks", () => {
    expect(stepCell(1, 2, "ArrowRight", 4)).toEqual({ week: 1, weekday: 3 });
    expect(stepCell(1, 6, "ArrowRight", 4)).toEqual({ week: 2, weekday: 0 });
    expect(stepCell(2, 0, "ArrowLeft", 4)).toEqual({ week: 1, weekday: 6 });
    expect(stepCell(1, 3, "ArrowDown", 4)).toEqual({ week: 2, weekday: 3 });
    expect(stepCell(2, 3, "ArrowUp", 4)).toEqual({ week: 1, weekday: 3 });
  });
  it("stops at the edges and ignores other keys", () => {
    expect(stepCell(1, 0, "ArrowLeft", 4)).toBe(null);
    expect(stepCell(1, 0, "ArrowUp", 4)).toBe(null);
    expect(stepCell(4, 6, "ArrowRight", 4)).toBe(null);
    expect(stepCell(4, 6, "ArrowDown", 4)).toBe(null);
    expect(stepCell(1, 0, "Enter", 4)).toBe(null);
  });
});

describe("rest days in the calendar", () => {
  const rest = (id, week, weekday) => ({ id, week, weekday, title: "Rest day", blocks: [], rest: true, restNote: "Walk" });
  it("a rest day takes the whole day", () => {
    const list = [rest("r", 1, 1), mk("a", 1, 2)];
    expect(cellFree(list, 1, 1)).toBe(false);
    expect(cellFree(list, 1, 2)).toBe(true);
    expect(cellEmpty(list, 1, 2)).toBe(false);
    expect(cellEmpty(list, 1, 3)).toBe(true);
  });
  it("only a rest day can go on an empty day, only a session on a day without one", () => {
    const list = [rest("r", 1, 1), mk("a", 1, 2)];
    expect(canPlace(list, 1, 2, rest("x", 1, 5))).toBe(false);
    expect(canPlace(list, 1, 3, rest("x", 1, 5))).toBe(true);
    expect(canPlace(list, 1, 1, mk("y", 1, 5))).toBe(false);
    expect(canPlace(list, 1, 2, mk("y", 1, 5))).toBe(true);
  });
  it("moving and copying respect that", () => {
    const list = [rest("r", 1, 1), mk("a", 1, 2)];
    expect(moveSession(list, "r", 1, 2)).toBe(null);
    expect(moveSession(list, "a", 1, 1)).toBe(null);
    expect(moveSession(list, "r", 1, 4).find((s) => s.id === "r").weekday).toBe(4);
    expect(copySession(list, "r", 1, 2)).toBe(null);
    expect(copySession(list, "r", 1, 5).sessions.length).toBe(3);
  });
  it("does not count rest days as training in the week figures", () => {
    const list = [rest("r", 1, 1), mk("a", 1, 2)];
    expect(weekStats(list, 1)).toEqual({ count: 1, days: 1, noRest: false });
  });
});
