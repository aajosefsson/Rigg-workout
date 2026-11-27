import { useState } from "react";
import { deleteDoc, doc } from "firebase/firestore";
import { db } from "../firebase";
import { formatDate } from "../lib/dates";
import { groupAssignments } from "../lib/programs";

const CHUNK = 5;

// The programs that were assigned to this client, with a way to remove all of their sessions
// or just the ticked ones. Sessions with logged results are marked.
export function ClientPrograms({ workouts }) {
  const groups = groupAssignments(workouts);
  const [openId, setOpenId] = useState(null);
  const [ticked, setTicked] = useState([]);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  if (!groups.length && !msg) return null;

  const open = groups.find((g) => g.assignmentId === openId);
  const toggle = (id) =>
    setTicked((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]));
  const close = () => {
    setOpenId(null);
    setTicked([]);
    setConfirm(false);
  };
  const withResults = open ? open.workouts.filter((w) => ticked.includes(w.id) && w.results).length : 0;

  const removeTicked = async () => {
    setBusy(true);
    let gone = 0,
      failed = 0;
    for (let i = 0; i < ticked.length; i += CHUNK) {
      const res = await Promise.allSettled(
        ticked.slice(i, i + CHUNK).map((id) => deleteDoc(doc(db, "clientWorkouts", id))),
      );
      res.forEach((r) => (r.status === "fulfilled" ? gone++ : failed++));
    }
    setBusy(false);
    setMsg(
      `Removed ${gone} session${gone !== 1 ? "s" : ""}.${failed ? ` ${failed} could not be removed, try again.` : ""}`,
    );
    close();
  };

  return (
    <div className="card mb-4">
      <div className="muted small mb-2" style={{ fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>
        Assigned programs
      </div>
      {msg && <p className="small mb-2" style={{ color: "#c8bfb0" }}>{msg}</p>}
      {groups.map((g) => (
        <div key={g.assignmentId} className="mb-2">
          <div className="flex-between" style={{ flexWrap: "wrap", gap: "8px" }}>
            <div>
              <strong>{g.programName}</strong>
              <div className="muted small">
                {g.workouts.length} session{g.workouts.length !== 1 ? "s" : ""} left · {formatDate(g.firstDate)} to {formatDate(g.lastDate)}
              </div>
            </div>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setMsg("");
                setOpenId(openId === g.assignmentId ? null : g.assignmentId);
                setTicked([]);
                setConfirm(false);
              }}
            >
              {openId === g.assignmentId ? "Hide" : "Remove sessions…"}
            </button>
          </div>
        </div>
      ))}

      {open && (
        <div className="mt-3" style={{ borderTop: "1px solid #3a2a1f", paddingTop: "12px" }}>
          <div className="flex gap-2 mb-2" style={{ flexWrap: "wrap" }}>
            <button className="btn btn-ghost btn-xs" onClick={() => setTicked(open.workouts.map((w) => w.id))}>Select all</button>
            <button className="btn btn-ghost btn-xs" onClick={() => setTicked([])}>Select none</button>
            <button
              className="btn btn-ghost btn-xs"
              onClick={() => setTicked(open.workouts.filter((w) => !w.results).map((w) => w.id))}
            >
              Select sessions without results
            </button>
          </div>
          {open.workouts.map((w) => (
            <label key={w.id} style={{ display: "flex", gap: "10px", alignItems: "center", padding: "6px 0", cursor: "pointer", margin: 0 }}>
              <input type="checkbox" checked={ticked.includes(w.id)} onChange={() => toggle(w.id)} style={{ width: "auto" }} />
              <span style={{ flex: 1 }}>
                {formatDate(w.date)}
                {w.title ? ` · ${w.title}` : ""}
              </span>
              {w.results && <span className="small" style={{ color: "#7dde7d" }}>results logged</span>}
            </label>
          ))}
          <div className="flex gap-2 mt-3" style={{ flexWrap: "wrap", alignItems: "center" }}>
            {!confirm ? (
              <button className="btn btn-danger btn-sm" disabled={!ticked.length || busy} onClick={() => setConfirm(true)}>
                Remove {ticked.length || ""} selected
              </button>
            ) : (
              <>
                <span className="small" style={{ color: "#ff9c9c" }}>
                  Remove {ticked.length} session{ticked.length !== 1 ? "s" : ""}
                  {withResults ? `, including ${withResults} with logged results (these are deleted too)` : ""}?
                </span>
                <button className="btn btn-danger btn-sm" disabled={busy} onClick={removeTicked}>
                  {busy ? "Removing…" : "Yes, remove"}
                </button>
                <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setConfirm(false)}>Keep</button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
