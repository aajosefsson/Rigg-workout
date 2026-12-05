import { describe, it, expect } from "vitest";
import { DEFAULT_TEMPLATE, cleanAnswers, cleanProspect, cleanTemplate, hasConsent, moveItem, needsDoctor, progress, shownSections } from "./consultation";

const clone = (o) => JSON.parse(JSON.stringify(o));

describe("consultation", () => {
  it("the standard template is valid", () => {
    const r = cleanTemplate(DEFAULT_TEMPLATE);
    expect(r.errors).toEqual([]);
    expect(r.ok).toBe(true);
    expect(r.value.sections.length).toBe(DEFAULT_TEMPLATE.sections.length);
  });
  it("hides athlete sections unless athlete", () => {
    const a = shownSections(DEFAULT_TEMPLATE, false).length;
    const b = shownSections(DEFAULT_TEMPLATE, true).length;
    expect(b - a).toBe(3);
  });
  it("counts answers, scales by number or note, and athlete parts only when on", () => {
    const base = progress({}, false);
    expect(base.done).toBe(0);
    expect(progress({}, true, ["running"]).total > base.total).toBe(true);
    expect(progress({ job: "Lärare", sleep_scale: 4, stress: " " }, false).done).toBe(2);
  });
  it("progress follows the template", () => {
    const t = { sections: [{ id: "s", title: "S", questions: [{ id: "q1", text: "A", type: "text" }] }] };
    expect(progress({ q1: "x" }, false, [], t)).toEqual({ done: 1, total: 2 });
  });
  it("reads consent and the doctor flag", () => {
    expect(hasConsent({ consent: "yes" })).toBe(true);
    expect(hasConsent({})).toBe(false);
    expect(needsDoctor({ screening: "yes" })).toBe(true);
    expect(needsDoctor({ screening: "no" })).toBe(false);
  });
  it("cleans answers", () => {
    expect(cleanAnswers({ job: "  Lärare ", empty: "  ", sleep_scale: 4, zero: 0, "bad key!": "x" })).toEqual({ job: "Lärare", sleep_scale: 4 });
  });
  it("moves items", () => {
    expect(moveItem([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
    expect(moveItem([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
    expect(moveItem([1, 2, 3], 2, 1)).toEqual([1, 2, 3]);
  });
  it("rejects bad templates", () => {
    expect(cleanTemplate({ sections: [] }).ok).toBe(false);
    const t = clone(DEFAULT_TEMPLATE);
    t.sections[0].questions[0].text = "  ";
    expect(cleanTemplate(t).ok).toBe(false);
    const d = clone(DEFAULT_TEMPLATE);
    d.sections[1].questions[0].id = d.sections[0].questions[0].id;
    expect(cleanTemplate(d).ok).toBe(false);
    const r = clone(DEFAULT_TEMPLATE);
    r.sections[0].questions[0].id = "consent";
    expect(cleanTemplate(r).ok).toBe(false);
    const e = clone(DEFAULT_TEMPLATE);
    e.sections[0].title = "";
    expect(cleanTemplate(e).ok).toBe(false);
  });
  it("tidies a template and keeps a yes/no warning", () => {
    const r = cleanTemplate({ sections: [{ id: "s1", title: " A ", questions: [{ id: "q1", text: " Hi ", type: "yesno", warning: " Call a doctor " }, { id: "q2", text: "B", type: "weird" }] }] });
    expect(r.value.sections[0]).toEqual({ id: "s1", title: "A", questions: [{ id: "q1", text: "Hi", type: "yesno", warning: "Call a doctor" }, { id: "q2", text: "B", type: "text" }] });
  });
  it("validates a prospect", () => {
    expect(cleanProspect({ name: "", email: "x" }).ok).toBe(false);
    const ok = cleanProspect({ name: " Eva ", email: "Eva@Mail.se", phone: " 070 " });
    expect(ok.value).toEqual({ name: "Eva", email: "Eva@Mail.se", emailLower: "eva@mail.se", phone: "070", note: "" });
    expect(cleanProspect({ name: "Eva" }).ok).toBe(true);
  });
});
