import { useState } from "react";
import "../timer.css";
import { COUNTDOWNS, formatClock, isFinished, secondsLabel, shownMs } from "../lib/timer";
import { Icon } from "./Icon";

// The timer strip above a block's inputs: stopwatch, countdown and the automatic rest after a set.
// `timer` comes from useTimer (the parent starts the rest timer when a set is marked Done).
// `rest` is the coach's rest length after a set, in seconds (0 = off); it is only shown here.
export function BlockTimer({ timer, rest }) {
  const { t, now, start, pause, resume, add, reset } = timer;
  const [open, setOpen] = useState(false);
  const finished = isFinished(t, now);
  const countdown = !!t && t.kind === "countdown";

  if (!t && !open)
    return (
      <button type="button" className="btn btn-ghost btn-xs bt-open" onClick={() => setOpen(true)}>
        <Icon name="timer" /> Timer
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
              <Icon name="play" /> Stopwatch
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
              <Icon name="x" />
            </button>
          </div>
          <div className="bt-rest">
            {rest > 0 ? `Rest after each set: ${secondsLabel(rest)}` : "No automatic rest timer for this block"}
          </div>
        </>
      )}
    </div>
  );
}
