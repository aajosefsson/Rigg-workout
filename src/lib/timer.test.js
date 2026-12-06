import { describe, it, expect } from "vitest";
import {
  startTimer,
  elapsedOf,
  shownMs,
  isFinished,
  pauseTimer,
  resumeTimer,
  addTime,
  finishTimer,
  formatClock,
  secondsLabel,
} from "./timer";

describe("timer", () => {
  it("counts a stopwatch from the clock", () => {
    const t = startTimer("stopwatch", 0, 1000);
    expect(shownMs(t, 1000)).toBe(0);
    expect(shownMs(t, 66000)).toBe(65000);
  });
  it("counts a countdown down and finishes", () => {
    const t = startTimer("countdown", 90, 0, "Rest");
    expect(shownMs(t, 30000)).toBe(60000);
    expect(isFinished(t, 89999)).toBe(false);
    expect(isFinished(t, 90000)).toBe(true);
    expect(shownMs(t, 200000)).toBe(0);
    expect(finishTimer(t).running).toBe(false);
  });
  it("pauses and resumes without losing time", () => {
    const t = startTimer("countdown", 60, 0);
    const p = pauseTimer(t, 20000);
    expect(p.running).toBe(false);
    expect(shownMs(p, 500000)).toBe(40000);
    const r = resumeTimer(p, 600000);
    expect(shownMs(r, 610000)).toBe(30000);
  });
  it("adds time to a countdown only", () => {
    const t = startTimer("countdown", 60, 0);
    expect(addTime(t, 15000).total).toBe(75000);
    expect(addTime(t, -100000).total).toBe(1000);
    const s = startTimer("stopwatch", 0, 0);
    expect(addTime(s, 15000)).toBe(s);
    expect(elapsedOf(null, 5)).toBe(0);
  });
  it("formats clocks", () => {
    expect(formatClock(83000)).toBe("1:23");
    expect(formatClock(3723000)).toBe("1:02:03");
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(500, true)).toBe("0:01");
    expect(secondsLabel(90)).toBe("90 s");
    expect(secondsLabel(120)).toBe("2 min");
  });
});
