import { useState } from "react";
import "../timer.css";
import { COUNTDOWNS, RESTS, formatClock, isFinished, secondsLabel, shownMs } from "../lib/timer";

// The timer strip above a block's inputs: stopwatch, countdown and the automatic rest after a set.
// `timer` comes from useTimer (the parent starts the rest timer when a set is marked Done).
// `rest` / `setRest` is the rest length in seconds (0 = off), kept per device by the parent.
export function BlockTimer({ timer, rest, setRest }) {
  const { t, now, start, pause, resume, add, reset } = timer;
  const [open, setOpen] = useState(false);
  const finished = isFinished(t, now);
  const countdown = !!t && t.kind === "countdown";

  if (!t && !open)
    return (
      <button type="button" className="btn btn-ghost btn-xs bt-open" onClick={() => setOpen(true)}>
        ⏱ Timer
      </button>
    );

  return (
    <div className={`bt${finished ? " bt-done" : ""}`} role="group" aria-label="Timer">
      {t ? (
        <>
          <div className="bt-clock" role="timer" aria-live="off">
            {t.label && <span className="bt-label">{finished ? `${t.label} over` : t.label}</span>}
            <span className="bt-time">{formatClock(shownMs(t, now), countdown)}</span>
          </div>
          <div className="bt-buttons">
            {!finished &&
              (t.running ? (
                <button type="button" className="btn btn-ghost btn-sm" onClick={pause}>
                  Pause
                </button>
              ) : (
                <button type="button" className="btn btn-primary btn-sm" onClick={resume}>
                  Resume
                </button>
              ))}
            {countdown && !finished && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => add(15000)}>
                +15 s
              </button>
            )}
            <button type="button" className={`btn btn-sm ${finished ? "btn-primary" : "btn-ghost"}`} onClick={reset}>
              {finished ? "OK" : countdown && t.label === "Rest" ? "Skip" : "Reset"}
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="bt-buttons">
            <button type="button" className="btn btn-primary btn-sm" onClick={() => start("stopwatch", 0, "")}>
              ▶ Stopwatch
            </button>
            <select
              className="bt-select"
              aria-label="Start a countdown"
              value=""
              onChange={(e) => e.target.value && start("countdown", Number(e.target.value), "")}
            >
              <option value="">Countdown…</option>
              {COUNTDOWNS.map((s) => (
                <option key={s} value={s}>
                  {secondsLabel(s)}
                </option>
              ))}
            </select>
            <button type="button" className="btn btn-ghost btn-xs" onClick={() => setOpen(false)} aria-label="Hide timer">
              ✕
            </button>
          </div>
          <label className="bt-rest">
            <span>Rest after a set</span>
            <select value={rest} onChange={(e) => setRest(Number(e.target.value))} aria-label="Rest after a set">
              {RESTS.map((s) => (
                <option key={s} value={s}>
                  {s ? secondsLabel(s) : "Off"}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
    </div>
  );
}
