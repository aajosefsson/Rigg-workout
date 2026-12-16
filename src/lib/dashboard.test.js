import { describe, it, expect } from "vitest";
import { buildDashboard, commentOf, dayLabel, filterCounts, filterRows, hasResults, niceDate } from "./dashboard";

const TODAY = "2026-11-28"; // a Saturday
const cl = (id, name) => ({ id, name, coachId: "c1", role: "member" });
const w = (id, clientId, date, results, title = "Session") => ({ id, clientId, date, title, results: results || null, blocks: [] });
const done = (comment) => ({ A: { Rounds: "3", ...(comment ? { Comment: comment } : {}) } });

describe("dashboard", () => {
  it("knows when a session has results and a comment", () => {
    expect(hasResults(w("1", "a", TODAY, null))).toBe(false);
    expect(hasResults(w("1", "a", TODAY, { A: {} }))).toBe(false);
    expect(hasResults(w("1", "a", TODAY, { A: { Rounds: " " } }))).toBe(false);
    expect(hasResults(w("1", "a", TODAY, done()))).toBe(true);
    expect(commentOf(w("1", "a", TODAY, done("knee sore")))).toBe("knee sore");
    expect(commentOf(w("1", "a", TODAY, done()))).toBe("");
  });
  it("labels dates", () => {
    expect(niceDate("2026-11-30")).toBe("Mon 30 Nov");
    expect(dayLabel(TODAY, TODAY)).toBe("Today");
    expect(dayLabel("2026-11-29", TODAY)).toBe("Tomorrow");
    expect(dayLabel("2026-12-01", TODAY)).toBe("Tue");
  });
  it("flags plans that ended, run out soon or are missing", () => {
    const d = buildDashboard({
      today: TODAY,
      clients: [cl("e", "Erik"), cl("m", "Marcus"), cl("a", "Anna"), cl("j", "Johan"), cl("s", "Sofia")],
      workouts: [
        w("1", "e", "2026-11-26"),
        w("2", "m", "2026-11-30"),
        w("3", "a", "2026-12-04"),
        w("4", "s", "2026-12-20"),
      ],
    });
    const plan = Object.fromEntries(d.rows.map((r) => [r.client.id, r.plan]));
    expect(plan).toEqual({ e: "ended", m: "ending", a: "ending", j: "none", s: "ok" });
    expect(d.plans.map((p) => p.name)).toEqual(["Johan", "Erik", "Marcus", "Anna"]);
    expect(d.stats.plansEnding).toBe(4);
    expect(d.attention[0].type === "no-plan" || d.attention[0].type === "plan-ended").toBe(true);
  });
  it("lists new results, comments and upcoming sessions", () => {
    const d = buildDashboard({
      today: TODAY,
      clients: [cl("a", "Anna"), cl("s", "Sofia")],
      workouts: [
        w("1", "a", "2026-11-28", done("felt strong")),
        w("2", "s", "2026-11-25", done()),
        w("3", "s", "2026-11-10", done()),
        w("4", "a", "2026-11-29"),
        w("5", "s", "2026-12-05"),
        w("6", "s", "2026-12-06"),
      ],
    });
    expect(d.results.map((r) => r.id)).toEqual(["1", "2"]);
    expect(d.comments.map((c) => c.text)).toEqual(["felt strong"]);
    expect(d.upcoming.map((u) => u.id)).toEqual(["1", "4"]); // today counts, 5 is 7 days away
    expect(d.stats).toEqual({ newResults: 2, upcoming: 2, plansEnding: 1, comments: 1 });
  });
  it("flags no activity and counts consistency", () => {
    const ws = [w("1", "l", "2026-11-12", done()), w("2", "l", "2026-11-17"), w("3", "l", "2026-11-20"), w("4", "l", "2026-12-30")];
    const d = buildDashboard({ today: TODAY, clients: [cl("l", "Linnea")], workouts: ws });
    const r = d.rows[0];
    expect(r.flags.map((f) => f.type)).toEqual(["no-activity"]);
    expect(r.flags[0].detail).toBe("Nothing logged for 16 days");
    expect(r.consistency).toEqual({ planned: 3, done: 1 });
  });
  it("filters and sorts client rows", () => {
    const d = buildDashboard({
      today: TODAY,
      clients: [cl("e", "Erik"), cl("s", "Sofia"), cl("a", "Anna")],
      workouts: [w("1", "e", "2026-11-20", done()), w("2", "s", "2026-12-20"), w("3", "s", "2026-11-27", done("sore")), w("4", "a", "2026-12-20")],
    });
    expect(filterRows(d.rows, "all").map((r) => r.client.name)).toEqual(["Erik", "Sofia", "Anna"]);
    expect(filterRows(d.rows, "attention").map((r) => r.client.name)).toEqual(["Erik", "Sofia"]);
    expect(filterRows(d.rows, "comments").map((r) => r.client.name)).toEqual(["Sofia"]);
    expect(filterCounts(d.rows)).toEqual({ attention: 2, all: 3, ending: 1, comments: 1, noactivity: 0 });
  });
  it("stops flagging a comment once the coach has replied, and lists unanswered ones first", () => {
    const answered = { ...w("1", "a", "2026-11-27", done("sore knee")), replies: { A: { text: "Rest it", at: "t1", by: "Coach" } } };
    const open = w("2", "b", "2026-11-26", done("too heavy"));
    const d = buildDashboard({ today: TODAY, clients: [cl("a", "Anna"), cl("b", "Bo")], workouts: [answered, open] });
    expect(d.comments.map((c) => c.name)).toEqual(["Bo", "Anna"]);
    expect(d.comments[1].reply.text).toBe("Rest it");
    const flags = Object.fromEntries(d.rows.map((r) => [r.client.id, r.flags.some((f) => f.type === "comment")]));
    expect(flags).toEqual({ a: false, b: true });
  });
});

describe("rest days on the dashboard", () => {
  it("are not counted as sessions", () => {
    const restDay = { id: "r", clientId: "a", date: "2026-11-28", title: "Rest day", blocks: [], rest: true, restNote: "Walk" };
    const d = buildDashboard({ today: TODAY, clients: [cl("a", "Anna")], workouts: [restDay] });
    expect(d.rows[0].plan).toBe("none");
    expect(d.rows[0].flags.some((f) => f.type === "no-plan")).toBe(true);
  });
});

describe("opening the session with a comment", () => {
  it("the comment flag and the results row know which session and block", () => {
    const wk = { id: "w9", clientId: "a", date: "2026-11-27", title: "Legs", blocks: [{ name: "B" }], results: { B: { Comment: "knee hurt" } }, doneBlocks: { B: true } };
    const d = buildDashboard({ today: TODAY, clients: [cl("a", "Anna")], workouts: [wk] });
    const flag = d.rows[0].flags.find((f) => f.type === "comment");
    expect(flag ? flag.workoutId : "none").toBe("w9");
    expect(flag ? flag.block : "none").toBe("B");
    expect(d.results[0].commentBlock).toBe("B");
  });
});

describe("marking a comment as read", () => {
  it("stops the attention flag without a reply, and sorts it after open comments", () => {
    const mk = (id, seen) => ({ id, clientId: "a", date: "2026-11-27", title: "S", blocks: [{ name: "A" }], results: { A: { Comment: "hmm" } }, doneBlocks: { A: true }, ...(seen ? { commentsSeen: { A: "2026-11-28T10:00:00Z" } } : {}) });
    const seen = buildDashboard({ today: TODAY, clients: [cl("a", "Anna")], workouts: [mk("w1", true)] });
    expect(seen.rows[0].flags.some((f) => f.type === "comment")).toBe(false);
    expect(seen.comments[0].seen).toBe(true);
    const open = buildDashboard({ today: TODAY, clients: [cl("a", "Anna")], workouts: [mk("w1", false)] });
    expect(open.rows[0].flags.some((f) => f.type === "comment")).toBe(true);
  });
});
