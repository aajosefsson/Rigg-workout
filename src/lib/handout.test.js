import { describe, it, expect } from "vitest";
import { buildHandout, columnsFor } from "./handout";

describe("handout", () => {
  it("uses the first line as headline and the rest as notes", () => {
    const h = buildHandout({ title: " Tisdag ", blocks: [{ name: "A", description: "AMRAP 12:\n\n10 Burpees\n10 Air squats", variables: ["Rounds", "Comment"] }] });
    expect(h.title).toBe("Tisdag");
    expect(h.blocks[0].headline).toBe("AMRAP 12:");
    expect(h.blocks[0].notes).toEqual(["10 Burpees", "10 Air squats"]);
    expect(h.blocks[0].singles).toEqual(["Rounds"]);
  });
  it("makes set boxes for exercises with sets and per-set variables", () => {
    const h = buildHandout({ blocks: [{ name: "B", description: "4 set", variables: ["Weight (kg)", "Reps"], sets: 4, exercises: ["Marklyft", " "] }] });
    const b = h.blocks[0];
    expect(b.exercises).toEqual(["Marklyft"]);
    expect(b.sets).toBe(4);
    expect(b.setBoxes).toEqual(["kg", "reps"]);
    expect(b.singles).toEqual([]);
  });
  it("falls back to a block title and no boxes without per-set data", () => {
    const b = buildHandout({ blocks: [{ name: "C", description: "", variables: ["Time"] }] }).blocks[0];
    expect(b.headline).toBe("Block C");
    expect(b.sets).toBe(1);
    expect(b.setBoxes).toEqual([]);
    expect(b.singles).toEqual(["Time"]);
  });
  it("picks columns", () => {
    expect(columnsFor(1, true)).toBe(1);
    expect(columnsFor(5, true)).toBe(3);
    expect(columnsFor(5, false)).toBe(4);
  });
});
