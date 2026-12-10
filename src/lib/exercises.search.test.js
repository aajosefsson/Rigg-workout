import { describe, it, expect } from "vitest";
import { searchExercises, filterExercises } from "./exercises";

const L = [
  { name: "Back Squat" },
  { name: "Front Squat" },
  { name: "Overhead Squat" },
  { name: "Pull-up" },
  { name: "Squat Clean" },
  { name: "Överhead Press" },
];
const names = (r) => r.map((e) => e.name);

describe("searchExercises", () => {
  it("matches parts of words and ranks starts first", () => {
    expect(names(searchExercises(L, "squ"))[0]).toBe("Squat Clean");
    expect(names(searchExercises(L, "squ")).length).toBe(4);
  });
  it("needs every word, in any order", () => {
    expect(names(searchExercises(L, "squat back"))).toEqual(["Back Squat"]);
    expect(names(searchExercises(L, "back sq"))).toEqual(["Back Squat"]);
  });
  it("ignores accents, case and hyphens", () => {
    expect(names(searchExercises(L, "OVERHEAD")).sort()).toEqual(["Overhead Squat", "Överhead Press"]);
    expect(names(searchExercises(L, "pull up"))).toEqual(["Pull-up"]);
  });
  it("returns nothing for an empty query, everything from filterExercises", () => {
    expect(searchExercises(L, "  ").length).toBe(0);
    expect(filterExercises(L, "").length).toBe(6);
    expect(filterExercises(L, "press").length).toBe(1);
  });
});
