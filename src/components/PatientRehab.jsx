import { useState, useEffect } from "react";
import {
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  collection,
  query,
  where,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../firebase";
import { todayStr, formatDate } from "../lib/dates";
import {
  NO_HEALTH_DATA_TEXT,
  MAX_EXERCISES,
  MAX_GOAL,
  cleanPlan,
  newExerciseId,
  weekOf,
  weekProgress,
  progressLabel,
  isPartial,
  noticeText,
} from "../lib/rehab";
import { ExerciseNameInput } from "./ExerciseNameInput";
import { Icon } from "./Icon";
import "../rehab.css";

// One patient's rehab for the physio: weekly goal, the exercises, and what the patient has done.
// An admin sees the same page but cannot change anything (readOnly).
export function PatientRehab({ patient, profile, authUser, readOnly, onBack, onChanged }) {
  const orgId = profile.orgId,
    uid = authUser.uid;
  const [loaded, setLoaded] = useState(false);
  const [goal, setGoal] = useState("3");
  const [exercises, setExercises] = useState([]);
  const [logs, setLogs] = useState([]);
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let off = false;
    (async () => {
      try {
        const cons = [where("orgId", "==", orgId), where("patientId", "==", patient.id)];
        if (!readOnly) cons.push(where("physioId", "==", uid));
        const [p, l] = await Promise.all([
          getDoc(doc(db, "rehabPlans", patient.id)),
          getDocs(query(collection(db, "rehabLogs"), ...cons)),
        ]);
        if (off) return;
        if (p.exists()) {
          setGoal(String(p.data().weeklyGoal));
          setExercises(p.data().exercises || []);
        }
        setLogs(
          l.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .sort((a, b) => (a.date < b.date ? 1 : -1)),
        );
        setLoaded(true);
      } catch {
        if (!off) {
          setMsg("Could not load this patient's rehab. Check your connection and the Firestore rules.");
          setLoaded(true);
        }
      }
    })();
    return () => {
      off = true;
    };
  }, [orgId, uid, patient.id, readOnly, tick]);

  const edit = (fn) => {
    setExercises(fn);
    setDirty(true);
  };
  const setField = (i, k, v) => edit((xs) => xs.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const move = (i, d) =>
    edit((xs) => {
      const j = i + d;
      if (j < 0 || j >= xs.length) return xs;
      const n = [...xs];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
  const remove = (i) => edit((xs) => xs.filter((_, j) => j !== i));
  const add = () => edit((xs) => [...xs, { id: newExerciseId(), name: "", description: "" }]);

  const savePlan = async () => {
    setMsg("");
    const r = cleanPlan({ weeklyGoal: goal, exercises });
    setErrors(r.errors);
    if (!r.ok) return;
    setBusy(true);
    try {
      await setDoc(doc(db, "rehabPlans", patient.id), {
        orgId,
        patientId: patient.id,
        physioId: uid,
        weeklyGoal: r.value.weeklyGoal,
        exercises: r.value.exercises,
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      });
      setExercises(r.value.exercises);
      setDirty(false);
      setMsg("Saved. The patient sees the new plan next time they open it.");
      onChanged?.();
    } catch {
      setMsg("Could not save the plan. Check your permissions and connection.");
    }
    setBusy(false);
  };

  const markRead = async (log) => {
    try {
      await updateDoc(doc(db, "rehabLogs", log.id), { alert: false, updatedAt: serverTimestamp() });
      setTick((t) => t + 1);
      onChanged?.();
    } catch {
      setMsg("Could not mark it as read.");
    }
  };

  const week = weekOf(todayStr());
  const progress = weekProgress(
    logs.filter((l) => l.week === week),
    Number(goal),
  );

  return (
    <div className="page rehab-page" style={{ position: "relative", zIndex: 1, maxWidth: "760px" }}>
      <button className="btn btn-ghost btn-sm mb-3" onClick={onBack}>
        <Icon name="arrowLeft" /> All patients
      </button>
      <h2 style={{ fontSize: "1.6rem", color: "#FF6B1A", marginBottom: 2 }}>{patient.name}</h2>
      <p className="muted small mb-3" style={{ overflowWrap: "anywhere" }}>
        {patient.email} · {NO_HEALTH_DATA_TEXT}
      </p>
      {msg && (
        <p className="small mb-3" style={{ color: "#c8bfb0" }}>
          {msg}
        </p>
      )}

      {!loaded ? (
        <p className="muted small">Loading…</p>
      ) : (
        <>
          <div className="card mb-3">
            <h3 style={{ fontSize: "1rem", color: "#FF6B1A", marginBottom: 8 }}>This week</h3>
            <b>{progressLabel(progress)}</b>
            {progress.met && <span className="rehab-chip ok">Goal reached</span>}
          </div>

          <div className="card mb-3">
            <h3 style={{ fontSize: "1rem", color: "#FF6B1A", marginBottom: 8 }}>Rehab plan</h3>
            <label htmlFor="rehab-goal">Sessions per week (goal)</label>
            <input
              id="rehab-goal"
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_GOAL}
              value={goal}
              disabled={readOnly}
              onChange={(e) => {
                setGoal(e.target.value);
                setDirty(true);
              }}
              style={{ maxWidth: 120 }}
            />
            {errors.weeklyGoal && (
              <p className="small" style={{ color: "#ff7070" }}>{errors.weeklyGoal}</p>
            )}

            <div style={{ marginTop: 14 }}>
              <label>Exercises (one session)</label>
              {exercises.length === 0 && (
                <p className="muted small">No exercises yet.</p>
              )}
              {exercises.map((e, i) => (
                <div key={e.id} className="rehab-edit-row">
                  <div className="rehab-edit-fields">
                    {readOnly ? (
                      <b>{e.name}</b>
                    ) : (
                      <ExerciseNameInput
                        value={e.name}
                        onChange={(v) => setField(i, "name", v)}
                        ariaLabel={`Exercise ${i + 1} name`}
                      />
                    )}
                    <textarea
                      rows={2}
                      maxLength={300}
                      aria-label={`Exercise ${i + 1} instructions`}
                      placeholder="Sets, reps, how to do it"
                      value={e.description || ""}
                      disabled={readOnly}
                      onChange={(ev) => setField(i, "description", ev.target.value)}
                    />
                  </div>
                  {!readOnly && (
                    <div className="rehab-edit-actions">
                      <button className="btn btn-ghost" aria-label={`Move exercise ${i + 1} up`} onClick={() => move(i, -1)}>
                        <Icon name="arrowUp" />
                      </button>
                      <button className="btn btn-ghost" aria-label={`Move exercise ${i + 1} down`} onClick={() => move(i, 1)}>
                        <Icon name="arrowDown" />
                      </button>
                      <button className="btn btn-danger" aria-label={`Remove exercise ${i + 1}`} onClick={() => remove(i)}>
                        <Icon name="x" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {errors.exercises && (
                <p className="small" style={{ color: "#ff7070" }}>{errors.exercises}</p>
              )}
              {!readOnly && (
                <div className="flex gap-2 mt-3" style={{ flexWrap: "wrap" }}>
                  <button
                    className="btn btn-ghost"
                    disabled={exercises.length >= MAX_EXERCISES}
                    onClick={add}
                  >
                    + Add exercise
                  </button>
                  <button className="btn btn-primary" disabled={busy || !dirty} onClick={savePlan}>
                    {busy ? "Saving…" : "Save plan"}
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="card mb-3">
            <h3 style={{ fontSize: "1rem", color: "#FF6B1A", marginBottom: 8 }}>Recent sessions</h3>
            {logs.length === 0 && <p className="muted small">Nothing logged yet.</p>}
            {logs.slice(0, 14).map((l) => (
              <div key={l.id} className="rehab-log">
                <div>
                  <b>{formatDate(l.date)}</b>
                  {l.completed ? (
                    <span className={`rehab-chip ${isPartial(l) ? "warn" : "ok"}`}>
                      {isPartial(l) ? `Done · ${l.ticked.length} of ${l.total}` : "Done"}
                    </span>
                  ) : (
                    <span className="rehab-chip">
                      In progress · {(l.ticked || []).length} of {l.total}
                    </span>
                  )}
                </div>
                {l.comment && <div className="small" style={{ color: "#c8bfb0", marginTop: 4 }}>“{l.comment}”</div>}
                {l.alert && !readOnly && (
                  <button className="btn btn-ghost btn-sm" style={{ marginTop: 6 }} onClick={() => markRead(l)}>
                    Mark as read{noticeText(l) ? ` (${noticeText(l)})` : ""}
                  </button>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
