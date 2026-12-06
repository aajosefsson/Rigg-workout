// Pure helpers for the stopwatch / countdown timer.
// A timer is { kind: "stopwatch" | "countdown", label, total (ms, countdown only), acc (ms already counted), startAt (epoch ms of the last start), running }
// Time is always worked out from the clock, never counted tick by tick, so a locked or throttled phone shows the right time on return.

export const COUNTDOWNS = [30, 60, 90, 120, 180, 300]; // seconds offered in the picker
export const RESTS = [0, 45, 60, 90, 120, 180]; // seconds of automatic rest after a set (0 = off)
export const DEFAULT_REST = 90;

export const startTimer = (kind, seconds, now, label = "") => ({
  kind,
  label,
  total: kind === "countdown" ? Math.max(1, Math.round(seconds)) * 1000 : 0,
  acc: 0,
  startAt: now,
  running: true,
});

export const elapsedOf = (t, now) => (t ? t.acc + (t.running ? Math.max(0, now - t.startAt) : 0) : 0);

// Milliseconds left for a countdown (never below 0); elapsed time for a stopwatch
export const shownMs = (t, now) => {
  if (!t) return 0;
  const e = elapsedOf(t, now);
  return t.kind === "countdown" ? Math.max(0, t.total - e) : e;
};

export const isFinished = (t, now) => !!t && t.kind === "countdown" && elapsedOf(t, now) >= t.total;

export const pauseTimer = (t, now) => (t && t.running ? { ...t, acc: elapsedOf(t, now), running: false } : t);
export const resumeTimer = (t, now) => (t && !t.running ? { ...t, startAt: now, running: true } : t);

// Countdown only: more (or less) time, never below one second in total
export const addTime = (t, ms) => (t && t.kind === "countdown" ? { ...t, total: Math.max(1000, t.total + ms) } : t);

// A countdown that ran out: stopped at its end
export const finishTimer = (t) => (t ? { ...t, acc: t.total, running: false } : t);

// 83000 -> "1:23", 3723000 -> "1:02:03"; countdowns round up so "0:00" only shows when really done
export const formatClock = (ms, roundUp = false) => {
  const total = Math.max(0, roundUp ? Math.ceil(ms / 1000) : Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
};

export const secondsLabel = (s) => (s % 60 === 0 && s >= 60 ? `${s / 60} min` : `${s} s`);
