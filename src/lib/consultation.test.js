import { describe, it, expect } from "vitest";
import { SECTIONS, cleanAnswers, cleanProspect, hasConsent, needsDoctor, progress, visibleSections } from "./consultation";

describe("consultation", () => {
  it("has unique question ids", () => {
    const ids = [];
    visibleSections(true).forEach((s) => {
      (s.questions || []).forEach((q) => ids.push(q.id));
      (s.groups || []).forEach((g) => g.questions.forEach((q) => ids.push(q.id)));
    });
    SECTIONS.forEach((s) => s.screening && ids.push(s.screening.id));
    ids.push("consent");
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("counts answers, scales by number or note, and athlete parts only when on", () => {
    const base = progress({}, false);
    expect(base.done).toBe(0);
    expect(progress({}, true, ["running"]).total > base.total).toBe(true);
    expect(progress({ job: "Lärare", sleep_scale: 4, stress: " " }, false).done).toBe(2);
  });
  it("reads consent and the doctor flag", () => {
    expect(hasConsent({ consent: "yes" })).toBe(true);
    expect(hasConsent({})).toBe(false);
    expect(needsDoctor({ screening: "yes" })).toBe(true);
    expect(needsDoctor({ screening: "no" })).toBe(false);
  });
  it("cleans answers", () => {
    const r = cleanAnswers({ job: "  Lärare ", empty: "  ", sleep_scale: 4, zero: 0, "bad key!": "x" });
    expect(r).toEqual({ job: "Lärare", sleep_scale: 4 });
  });
  it("validates a prospect", () => {
    expect(cleanProspect({ name: "", email: "x" }).ok).toBe(false);
    const ok = cleanProspect({ name: " Eva ", email: "Eva@Mail.se", phone: " 070 " });
    expect(ok.value).toEqual({ name: "Eva", email: "Eva@Mail.se", emailLower: "eva@mail.se", phone: "070", note: "" });
    expect(cleanProspect({ name: "Eva" }).ok).toBe(true);
  });
});
