import { describe, it, expect } from "vitest";
import { cleanQuestions, planDates, newDatesOnly, checkInStatus, buildCheckIns, openForClient, cleanAnswers, DEFAULT_QUESTIONS } from "./checkins";

const T = "2026-11-28";
const base = { clientId: "a", date: "2026-12-03", sent: false, questions: DEFAULT_QUESTIONS };

describe("checkins", () => {
  it("cleans questions", () => {
    const r = cleanQuestions([{ id: "x", text: "  Hi " }, { id: "x", text: "Dup" }, { id: "y", text: "  " }]);
    expect(r).toHaveLength(2);
    expect(r[0].text).toBe("Hi");
    expect(r[0].id === r[1].id).toBe(false);
  });
  it("plans dates and skips existing", () => {
    const d = planDates("2026-12-03", 3, 2);
    expect(d).toEqual(["2026-12-03", "2026-12-17", "2026-12-31"]);
    expect(newDatesOnly(d, [{ date: "2026-12-17" }])).toHaveLength(2);
  });
  it("statuses", () => {
    expect(checkInStatus(base, T).key).toBe("planned");
    expect(checkInStatus({ ...base, date: "2026-11-29" }, T).key).toBe("tosend");
    expect(checkInStatus({ ...base, date: "2026-11-20" }, T).key).toBe("late");
    expect(checkInStatus({ ...base, sent: true }, T).key).toBe("waiting");
    expect(checkInStatus({ ...base, sent: true, answeredAt: {} }, T).key).toBe("answered");
    expect(checkInStatus({ ...base, sent: true, answeredAt: {}, coachReply: "Bra" }, T).key).toBe("done");
  });
  it("builds dashboard summary", () => {
    const list = [
      { ...base, id: "1", sent: true, answeredAt: {} },
      { ...base, id: "2", date: "2026-11-20" },
      { ...base, id: "3", clientId: "gone" },
    ];
    const r = buildCheckIns(list, (id) => (id === "a" ? "Anna" : ""), T);
    expect(r.needsReply).toHaveLength(1);
    expect(r.toSend).toHaveLength(1);
    expect(r.attention).toBe(2);
    expect(r.week).toBe(1);
  });
  it("client lists and answers", () => {
    expect(openForClient([{ ...base, sent: true }, base])).toHaveLength(1);
    expect(cleanAnswers([{ id: "a" }, { id: "b" }], { a: " x ", b: "  ", c: "z" })).toEqual({ a: "x" });
  });
});
