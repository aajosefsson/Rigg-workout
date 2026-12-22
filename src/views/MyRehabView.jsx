import { useState, useEffect } from "react";
import {
  doc,
  getDoc,
  getDocs,
  setDoc,
  collection,
  query,
  where,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../firebase";
import { todayStr, formatDate } from "../lib/dates";
import {
  NO_HEALTH_DATA_TEXT,
  MAX_COMMENT,
  weekOf,
  logIdOf,
  makeLog,
  weekProgress,
  progressLabel,
  weekStatus,
  patientReminder,
} from "../lib/rehab";
import { useExerciseLibrary } from "../hooks/useExerciseLibrary";
import { ExerciseVideos } from "../components/ExerciseVideos";
import { Icon } from "../components/Icon";
import "../rehab.css";

// ─── MY REHAB (what a patient sees: today's exercises, tick them off, finish the session) ───
export function MyRehabView({ profile, authUser }) {
  const uid = authUser.uid;
  const today = todayStr();
  const week = weekOf(today);
  const library = useExerciseLibrary();
  const [plan, setPlan] = useState(null); // null = loading, false = no plan yet
  const [weekLogs, setWeekLogs] = useState([]);
  const [comment, setComment] = useState("");
  const [loadErr, setLoadErr] = useState("");
  const [msg, setMsg] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let off = false;
    (async () => {
      try {
        const [p, l] = await Promise.all([
          getDoc(doc(db, "rehabPlans", uid)),
          getDocs(
            query(
              collection(db, "rehabLogs"),
              where("patientId", "==", uid),
              where("week", "==", week),
            ),
          ),
        ]);
        if (off) return;
        setPlan(p.exists() ? p.data() : false);
        const logs = l.docs.map((d) => ({ id: d.id, ...d.data() }));
        setWeekLogs(logs);
        setComment(logs.find((x) => x.date === today)?.comment || "");
      } catch {
        if (!off) {
          setPlan(false);
          setLoadErr("Could not load your rehab plan. Check your connection and try again.");
        }
      }
    })();
    return () => {
      off = true;
    };
  }, [uid, week, today]);

  const todayLog = weekLogs.find((l) => l.date === today) || null;
  const ticked = todayLog?.ticked || [];
  const done = !!todayLog?.completed;
  const exercises = plan?.exercises || [];
  const progress = weekProgress(weekLogs, plan?.weeklyGoal);
  const reminder = patientReminder(
    weekStatus({ done: progress.done, goal: plan?.weeklyGoal, today, todayDone: done }),
  );

  // Saves today's document; the screen updates at once and a failure is shown
  const save = async (next) => {
    const log = makeLog({
      plan,
      patient: { id: uid, orgId: profile.orgId, physioId: profile.coachId },
      date: today,
      ticked: next.ticked ?? ticked,
      completed: next.completed ?? done,
      comment: next.comment ?? comment,
    });
    const before = weekLogs;
    setWeekLogs((ls) => [...ls.filter((l) => l.date !== today), { id: logIdOf(uid, today), ...log }]);
    setSaving(true);
    setMsg("");
    try {
      await setDoc(doc(db, "rehabLogs", logIdOf(uid, today)), {
        ...log,
        updatedAt: serverTimestamp(),
      });
    } catch {
      setWeekLogs(before);
      setMsg("Could not save. Check your connection and try again.");
    }
    setSaving(false);
  };

  const toggle = (id) =>
    save({ ticked: ticked.includes(id) ? ticked.filter((x) => x !== id) : [...ticked, id] });

  const finish = () => {
    if (ticked.length < exercises.length && !confirming) {
      setConfirming(true);
      return;
    }
    setConfirming(false);
    save({ completed: true });
  };

  const first = profile?.name ? profile.name.split(" ")[0] : "";

  if (plan === null)
    return (
      <div className="page text-center muted" style={{ position: "relative", zIndex: 1 }}>
        Loading your rehab plan…
      </div>
    );

  if (!plan)
    return (
      <div className="page" style={{ position: "relative", zIndex: 1, maxWidth: "560px" }}>
        <div className="card" style={{ padding: "28px" }}>
          <h2 style={{ fontSize: "1.5rem", color: "#FF6B1A", marginBottom: "8px" }}>
            WELCOME{first ? `, ${first.toUpperCase()}` : ""}
          </h2>
          {loadErr ? (
            <p className="small" style={{ color: "#ff7070" }}>{loadErr}</p>
          ) : (
            <p className="small" style={{ color: "#c8bfb0", marginBottom: 10 }}>
              Your physiotherapist has not added your rehab plan yet. It will show up here, and you
              can then tick off what you have done and leave a comment.
            </p>
          )}
          <p className="muted small">{NO_HEALTH_DATA_TEXT}</p>
        </div>
      </div>
    );

  return (
    <div className="page rehab-page" style={{ position: "relative", zIndex: 1, maxWidth: "640px" }}>
      <h2 style={{ fontSize: "1.6rem", color: "#FF6B1A", marginBottom: 2 }}>MY REHAB</h2>
      <p className="muted small mb-3">{formatDate(today)}</p>

      <div className="card rehab-week mb-3">
        <div className="flex-between">
          <b>{progressLabel(progress)}</b>
          {progress.met && <span className="rehab-met"><Icon name="check" /> Goal reached</span>}
        </div>
        <div className="rehab-bar" aria-hidden="true">
          <div
            className="rehab-bar-fill"
            style={{ width: `${Math.min(100, progress.goal ? (progress.done / progress.goal) * 100 : 0)}%` }}
          />
        </div>
      </div>

      {reminder && (
        <div className="card card-orange mb-3" role="status">
          <p className="small">{reminder}</p>
        </div>
      )}

      <div className="card mb-3">
        <h3 style={{ fontSize: "1rem", color: "#FF6B1A", marginBottom: 8 }}>
          Today's session {done && <span className="rehab-met"><Icon name="check" /> Done</span>}
        </h3>
        {exercises.map((e) => {
          const on = ticked.includes(e.id);
          return (
            <label key={e.id} className={`rehab-ex ${on ? "on" : ""}`}>
              <input
                type="checkbox"
                checked={on}
                disabled={saving}
                onChange={() => toggle(e.id)}
              />
              <span className="rehab-ex-text">
                <span className="rehab-ex-name">{e.name}</span>
                {e.description && <span className="rehab-ex-desc">{e.description}</span>}
              </span>
            </label>
          );
        })}
        <div className="rehab-videos">
          <ExerciseVideos exercises={exercises.map((e) => e.name)} videoFor={library.videoFor} />
        </div>
      </div>

      <div className="card mb-3">
        <label htmlFor="rehab-comment" style={{ fontWeight: 600 }}>
          Comment to your physio (optional)
        </label>
        <textarea
          id="rehab-comment"
          rows={3}
          maxLength={MAX_COMMENT}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="For example: that was easy, or I need help with an exercise"
        />
        <p className="rehab-warn">{NO_HEALTH_DATA_TEXT}</p>
        <button
          className="btn btn-ghost rehab-btn"
          disabled={saving || comment.trim() === (todayLog?.comment || "")}
          onClick={() => save({ comment })}
        >
          Save comment
        </button>
      </div>

      {confirming && (
        <div className="card card-orange mb-3" role="alert">
          <p className="small mb-2">
            You have ticked {ticked.length} of {exercises.length} exercises. Mark the session as
            done anyway? Your physio will see which exercises were left.
          </p>
          <div className="flex gap-2" style={{ flexWrap: "wrap" }}>
            <button className="btn btn-primary rehab-btn" onClick={finish}>
              Yes, mark as done
            </button>
            <button className="btn btn-ghost rehab-btn" onClick={() => setConfirming(false)}>
              Keep going
            </button>
          </div>
        </div>
      )}

      {done ? (
        <button
          className="btn btn-ghost rehab-btn rehab-wide"
          disabled={saving}
          onClick={() => save({ completed: false })}
        >
          Undo "session done"
        </button>
      ) : (
        <button
          className="btn btn-primary rehab-btn rehab-wide"
          disabled={saving || confirming}
          onClick={finish}
        >
          <Icon name="check" /> Mark session as done
        </button>
      )}
      {msg && (
        <p className="small mt-2" style={{ color: "#ff7070" }}>
          {msg}
        </p>
      )}
    </div>
  );
}
