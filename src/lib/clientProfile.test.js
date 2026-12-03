import { describe, it, expect } from "vitest";
import { ageOn, cleanFacts } from "./clientProfile";

const T = "2026-12-02";
describe("clientProfile", () => {
  it("counts whole years", () => {
    expect(ageOn("1990-12-02", T)).toBe(36);
    expect(ageOn("1990-12-03", T)).toBe(35);
    expect(ageOn("2026-12-03", T)).toBeNull();
    expect(ageOn("", T)).toBeNull();
    expect(ageOn("nonsense", T)).toBeNull();
  });
  it("accepts empty facts and comma decimals", () => {
    const r = cleanFacts({ birthDate: "", heightCm: "", weightKg: "72,5" }, T);
    expect(r.ok).toBe(true);
    expect(r.value).toEqual({ birthDate: null, heightCm: null, weightKg: 72.5 });
  });
  it("rejects values out of range", () => {
    const r = cleanFacts({ birthDate: "2030-01-01", heightCm: "20", weightKg: "abc" }, T);
    expect(r.ok).toBe(false);
    expect(Object.keys(r.errors)).toEqual(["birthDate", "heightCm", "weightKg"]);
  });
});
