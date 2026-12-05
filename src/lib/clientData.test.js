import { describe, it, expect } from "vitest";
import { cleanGoal, cleanMeasurement, cleanNote, daysLeftText, sortGoals, withChanges } from "./clientData";

describe("clientData", () => {
  it("validates a goal", () => {
    expect(cleanGoal({ title: " " }).ok).toBe(false);
    expect(cleanGoal({ title: "Squat 100 kg", targetDate: "x" }).ok).toBe(false);
    expect(cleanGoal({ title: "Squat 100 kg", targetDate: "2027-03-01", status: "bad" }).value).toEqual({ title: "Squat 100 kg", targetDate: "2027-03-01", note: "", status: "active" });
  });
  it("counts days", () => {
    expect(daysLeftText("2026-12-10", "2026-12-05")).toBe("5 days left");
    expect(daysLeftText("2026-12-06", "2026-12-05")).toBe("1 day left");
    expect(daysLeftText("2026-12-05", "2026-12-05")).toBe("Today");
    expect(daysLeftText("2026-12-03", "2026-12-05")).toBe("2 days overdue");
    expect(daysLeftText("", "2026-12-05")).toBe("");
  });
  it("validates a measurement", () => {
    expect(cleanMeasurement({ date: "2026-12-05" }).errors.values).toBe("Add at least one measurement.");
    expect(cleanMeasurement({ date: "2026-12-05", weightKg: "900" }).ok).toBe(false);
    expect(cleanMeasurement({ date: "", weightKg: "80" }).ok).toBe(false);
    const r = cleanMeasurement({ date: "2026-12-05", weightKg: "80,55", waistCm: "", note: " hi " });
    expect(r.value).toEqual({ date: "2026-12-05", weightKg: 80.6, note: "hi" });
  });
  it("shows changes against the previous entry", () => {
    const rows = withChanges([
      { id: "a", date: "2026-11-01", weightKg: 82 },
      { id: "b", date: "2026-12-01", weightKg: 80.5, waistCm: 90 },
      { id: "c", date: "2026-11-15", waistCm: 92 },
    ]);
    expect(rows.map((r) => r.id).join("")).toBe("bca");
    expect(rows[0].change).toEqual({ weightKg: -1.5, waistCm: -2 });
    expect(rows[2].change).toEqual({});
  });
  it("cleans a note and sorts goals", () => {
    expect(cleanNote("  ").ok).toBe(false);
    expect(cleanNote(" x ").value).toBe("x");
    const s = sortGoals([{ id: 1, status: "dropped" }, { id: 2, status: "active", targetDate: "2027-01-01" }, { id: 3, status: "active", targetDate: "2026-12-31" }]);
    expect(s.map((g) => g.id).join("")).toBe("321");
  });
});
