import { describe, it, expect } from "vitest";
import { homeFor, landsOnOwnPage, NO_HEALTH_DATA_TEXT } from "./rehab";
import { roleLabel, roleWordSv } from "./invites";

describe("homeFor", () => {
  it("sends every role to its own start page", () => {
    expect(homeFor("admin")).toBe("dashboard");
    expect(homeFor("coach")).toBe("dashboard");
    expect(homeFor("member")).toBe("myplan");
    expect(homeFor("physio")).toBe("patients");
    expect(homeFor("patient")).toBe("myrehab");
  });
  it("falls back to Home for no role", () => {
    expect(homeFor(null)).toBe("member");
  });
});

describe("landsOnOwnPage", () => {
  it("is true for clients, physios and patients only", () => {
    expect(landsOnOwnPage("member")).toBe(true);
    expect(landsOnOwnPage("physio")).toBe(true);
    expect(landsOnOwnPage("patient")).toBe(true);
    expect(landsOnOwnPage("coach")).toBe(false);
    expect(landsOnOwnPage("admin")).toBe(false);
  });
});

describe("role words", () => {
  it("labels roles in the app and in the mail", () => {
    expect(roleLabel("member")).toBe("client");
    expect(roleLabel("patient")).toBe("patient");
    expect(roleWordSv("physio")).toBe("fysioterapeut");
    expect(roleWordSv("patient")).toBe("patient");
    expect(roleWordSv("member")).toBe("klient");
    expect(roleWordSv("coach")).toBe("coach");
  });
  it("warns about health data and names Cosmic", () => {
    expect(NO_HEALTH_DATA_TEXT.includes("Cosmic")).toBe(true);
  });
});

import {
  cleanExercises,
  cleanPlan,
  makeLog,
  isPartial,
  weekProgress,
  progressLabel,
  noticeText,
  logIdOf,
  weekOf,
} from "./rehab";

const plan = {
  weeklyGoal: 3,
  exercises: [
    { id: "a", name: "Bridge" },
    { id: "b", name: "Clamshell" },
    { id: "c", name: "Step up" },
  ],
};
const patient = { id: "p1", orgId: "o1", physioId: "f1" };

describe("cleanExercises / cleanPlan", () => {
  it("drops blank names and trims", () => {
    const r = cleanExercises([{ id: "x", name: "  Bridge " }, { name: "" }, { name: "  " }]);
    expect(r).toHaveLength(1);
    expect(r[0].name).toBe("Bridge");
    expect(r[0].id).toBe("x");
  });
  it("gives new exercises an id", () => {
    expect(cleanExercises([{ name: "A" }])[0].id.length > 3).toBe(true);
  });
  it("needs a goal from 1 to 14 and at least one exercise", () => {
    expect(cleanPlan({ weeklyGoal: 0, exercises: [{ name: "A" }] }).ok).toBe(false);
    expect(cleanPlan({ weeklyGoal: 15, exercises: [{ name: "A" }] }).ok).toBe(false);
    expect(cleanPlan({ weeklyGoal: 2.5, exercises: [{ name: "A" }] }).ok).toBe(false);
    expect(cleanPlan({ weeklyGoal: 3, exercises: [] }).ok).toBe(false);
    const ok = cleanPlan({ weeklyGoal: "4", exercises: [{ name: "A" }] });
    expect(ok.ok).toBe(true);
    expect(ok.value.weeklyGoal).toBe(4);
  });
});

describe("makeLog", () => {
  it("only keeps ticks that belong to the plan and counts the total", () => {
    const l = makeLog({ plan, patient, date: "2026-12-17", ticked: ["a", "a", "zzz"], completed: false, comment: "" });
    expect(l.ticked).toEqual(["a"]);
    expect(l.total).toBe(3);
    expect(l.week).toBe("2026-12-14");
    expect(l.alert).toBe(false);
    expect(l.physioId).toBe("f1");
  });
  it("raises a notice for a finished session with unticked exercises", () => {
    const l = makeLog({ plan, patient, date: "2026-12-17", ticked: ["a", "b"], completed: true, comment: "" });
    expect(l.alert).toBe(true);
    expect(isPartial(l)).toBe(true);
    expect(noticeText(l)).toBe("did 2 of 3 exercises");
  });
  it("no notice when everything is ticked and there is no comment", () => {
    const l = makeLog({ plan, patient, date: "2026-12-17", ticked: ["a", "b", "c"], completed: true, comment: "  " });
    expect(l.alert).toBe(false);
    expect(isPartial(l)).toBe(false);
  });
  it("a comment raises a notice and is limited to 500 characters", () => {
    const l = makeLog({ plan, patient, date: "2026-12-17", ticked: ["a", "b", "c"], completed: true, comment: "x".repeat(600) });
    expect(l.alert).toBe(true);
    expect(l.comment.length).toBe(500);
    expect(noticeText(l)).toBe("left a comment");
  });
});

describe("week", () => {
  it("counts finished sessions against the goal", () => {
    const p = weekProgress([{ completed: true }, { completed: false }, { completed: true }], 3);
    expect(p.done).toBe(2);
    expect(p.left).toBe(1);
    expect(p.met).toBe(false);
    expect(progressLabel(p)).toBe("2 of 3 this week");
    expect(weekProgress([{ completed: true }], 1).met).toBe(true);
    expect(progressLabel(weekProgress([], 0))).toBe("0 this week (no goal set)");
  });
  it("builds ids and weeks", () => {
    expect(logIdOf("p1", "2026-12-17")).toBe("p1_2026-12-17");
    expect(weekOf("2026-12-20")).toBe("2026-12-14");
  });
});

import { daysLeftInWeek, weekStatus, statusChip, patientReminder, doneToday } from "./rehab";

describe("weekly goal reminders", () => {
  it("counts the days left, today included until today's session is done", () => {
    expect(daysLeftInWeek("2026-12-14", false)).toBe(7); // Monday
    expect(daysLeftInWeek("2026-12-17", false)).toBe(4); // Thursday
    expect(daysLeftInWeek("2026-12-20", false)).toBe(1); // Sunday
    expect(daysLeftInWeek("2026-12-20", true)).toBe(0);
  });
  it("on track early in the week", () => {
    expect(weekStatus({ done: 0, goal: 3, today: "2026-12-14", todayDone: false }).state).toBe("ontrack");
  });
  it("tight when every remaining day is needed", () => {
    const s = weekStatus({ done: 0, goal: 4, today: "2026-12-17", todayDone: false });
    expect(s.state).toBe("tight");
    expect(statusChip(s)).toBe("Tight week · 4 sessions left, 4 days left");
    expect(patientReminder(s)).toBe("Every day counts this week: 4 sessions left and 4 days left.");
  });
  it("behind when the goal cannot be reached", () => {
    const s = weekStatus({ done: 1, goal: 3, today: "2026-12-20", todayDone: false });
    expect(s.state).toBe("behind");
    expect(statusChip(s)).toBe("Behind · 2 sessions left, 1 day left");
    expect(patientReminder(s).includes("out of reach")).toBe(true);
  });
  it("a session done today uses up today", () => {
    expect(weekStatus({ done: 2, goal: 3, today: "2026-12-20", todayDone: true }).state).toBe("behind");
    expect(weekStatus({ done: 2, goal: 3, today: "2026-12-19", todayDone: true }).state).toBe("tight");
  });
  it("met and none say nothing", () => {
    const m = weekStatus({ done: 3, goal: 3, today: "2026-12-20", todayDone: true });
    expect(m.state).toBe("met");
    expect(statusChip(m)).toBe("");
    expect(patientReminder(m)).toBe("");
    expect(weekStatus({ done: 0, goal: 0, today: "2026-12-14", todayDone: false }).state).toBe("none");
  });
  it("finds a finished session today", () => {
    expect(doneToday([{ date: "2026-12-20", completed: true }], "2026-12-20")).toBe(true);
    expect(doneToday([{ date: "2026-12-20", completed: false }], "2026-12-20")).toBe(false);
    expect(doneToday([{ date: "2026-12-19", completed: true }], "2026-12-20")).toBe(false);
  });
});
