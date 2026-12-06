import { useCallback, useEffect, useRef, useState } from "react";
import { addTime, finishTimer, isFinished, pauseTimer, resumeTimer, startTimer } from "../lib/timer";

let audio = null; // created on a tap, so the browser lets it play later
const unlockAudio = () => {
  try {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === "suspended") audio.resume();
  } catch {
    audio = null;
  }
};
// Three short beeps and a buzz when a countdown runs out
const signal = () => {
  try {
    if (navigator.vibrate) navigator.vibrate([200, 100, 200, 100, 400]);
  } catch {
    /* no vibration here */
  }
  if (!audio) return;
  try {
    [0, 0.25, 0.5].forEach((d) => {
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.2, audio.currentTime + d);
      g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + d + 0.18);
      o.connect(g);
      g.connect(audio.destination);
      o.start(audio.currentTime + d);
      o.stop(audio.currentTime + d + 0.2);
    });
  } catch {
    /* no sound here */
  }
};

// One timer (stopwatch or countdown). The time comes from the clock; `now` only makes the screen redraw.
export function useTimer() {
  const [t, setT] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const tRef = useRef(null);
  useEffect(() => {
    tRef.current = t;
  }, [t]);

  const running = !!t && t.running;
  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (isFinished(tRef.current, n)) {
        setT((p) => (p && p.running ? finishTimer(p) : p));
        signal();
      }
    }, 250);
    return () => clearInterval(id);
  }, [running]);

  // coming back to the page: catch up at once (and ring if a countdown ended meanwhile)
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState !== "visible") return;
      const n = Date.now();
      setNow(n);
      if (isFinished(tRef.current, n) && tRef.current.running) {
        setT((p) => (p && p.running ? finishTimer(p) : p));
        signal();
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const start = useCallback((kind, seconds, label) => {
    unlockAudio();
    const n = Date.now();
    setNow(n);
    setT(startTimer(kind, seconds, n, label));
  }, []);
  const pause = useCallback(() => {
    const n = Date.now();
    setNow(n);
    setT((p) => pauseTimer(p, n));
  }, []);
  const resume = useCallback(() => {
    const n = Date.now();
    setNow(n);
    setT((p) => resumeTimer(p, n));
  }, []);
  const add = useCallback((ms) => setT((p) => addTime(p, ms)), []);
  const reset = useCallback(() => setT(null), []);

  return { t, now, start, pause, resume, add, reset };
}
