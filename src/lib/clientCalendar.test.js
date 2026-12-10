import { describe, it, expect } from "vitest";
import { dateAt, planCopies, toCalSessions } from "./clientCalendar";

const w = (id, date) => ({ id, date, title: id, blocks: [] });

describe("clientCalendar rest days", () => {
  it("keeps the rest flag and note in the calendar and blocks copies onto occupied days", () => {
    const rest = { id: "r", date: "2026-11-24", title: "Rest day", blocks: [], rest: true, restNote: "Walk" };
    const cal = toCalSessions([rest], "2026-11-23", 4);
    expect(cal[0]).toMatchObject({ rest: true, restNote: "Walk", weekday: 1 });
    const both = planCopies([w("a", "2026-12-01")], [rest], [1]);
    expect(both.creates.length).toBe(0);
    expect(both.skipped).toBe(1);
    const free = planCopies([], [rest], [1, 2]);
    expect(free.creates.map((c) => c.date)).toEqual(["2026-12-01", "2026-12-08"]);
    const onRest = planCopies([rest], [w("a", "2026-11-17")], [1]);
    expect(onRest.creates.length).toBe(0);
  });
});

describe("clientCalendar", () => {
  it("places sessions in the window by date", () => {
    const list = [w("a", "2026-11-23"), w("b", "2026-11-26"), w("c", "2026-12-08"), w("d", "2027-01-30"), w("e", "2026-11-22")];
    const cal = toCalSessions(list, "2026-11-23", 4);
    expect(cal.map((s) => [s.id, s.week, s.weekday])).toEqual([
      ["a", 1, 0],
      ["b", 1, 3],
      ["c", 3, 1],
    ]);
    expect(dateAt("2026-11-23", 3, 1)).toBe("2026-12-08");
  });
  it("plans copies and skips full days", () => {
    const existing = [w("x", "2026-12-01"), w("y", "2026-12-01")];
    const src = [w("a", "2026-11-24"), w("b", "2026-11-26")];
    const r = planCopies([...existing, ...src], src, [1]);
    expect(r.creates.map((c) => c.date)).toEqual(["2026-12-03"]);
    expect(r.skipped).toBe(1);
  });
  it("repeats over several weeks without exceeding two per day", () => {
    const src = [w("a", "2026-11-23"), w("b", "2026-11-23")];
    const r = planCopies(src, src, [1, 2]);
    expect(r.creates.map((c) => c.date)).toEqual(["2026-11-30", "2026-11-30", "2026-12-07", "2026-12-07"]);
    expect(r.skipped).toBe(0);
  });
});
