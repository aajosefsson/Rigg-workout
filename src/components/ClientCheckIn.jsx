import { useEffect, useState } from "react";
import { collection, doc, onSnapshot, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";
import { formatDate } from "../lib/dates";
import { MAX_ANSWER, answeredForClient, cleanAnswers, isReplied, openForClient } from "../lib/checkins";
import { Icon } from "./Icon";

function Form({ c }) {
  const [vals, setVals] = useState(c.answers || {});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [saved, setSaved] = useState(false);
  const filled = cleanAnswers(c.questions, vals);
  const submit = async () => {
    setBusy(true);
    setErr("");
    try {
      await updateDoc(doc(db, "checkIns", c.id), { answers: filled, answeredAt: serverTimestamp(), updatedAt: serverTimestamp() });
      setSaved(true);
    } catch {
      setErr("Could not send. Check your connection and try again.");
    }
    setBusy(false);
  };
  return (
    <div className="card mb-4" style={{ borderColor: "rgba(255,107,26,0.5)" }}>
      <div className="small" style={{ color: "#FF9A4D", fontWeight: 700, letterSpacing: "0.06em" }}>CHECK-IN</div>
      <h3 style={{ margin: "2px 0 4px" }}>{formatDate(c.date)}</h3>
      <p className="small muted mb-3">Your coach has sent you a check-in. Answer when you have a few minutes – short answers are fine.</p>
      {c.questions.map((q) => (
        <div key={q.id} className="mb-3">
          <label htmlFor={`${c.id}-${q.id}`} style={{ display: "block", marginBottom: 4 }}>{q.text}</label>
          <textarea id={`${c.id}-${q.id}`} value={vals[q.id] || ""} maxLength={MAX_ANSWER} onChange={(e) => setVals({ ...vals, [q.id]: e.target.value })} />
        </div>
      ))}
      {err && <div role="alert" style={{ color: "#ff7070", fontSize: "0.85rem" }} className="mb-2">{err}</div>}
      <button type="button" className="btn btn-primary" disabled={busy || saved || Object.keys(filled).length === 0} onClick={submit}>
        {saved ? <>Sent <Icon name="check" /></> : busy ? "Sending…" : "Send to coach"}
      </button>
    </div>
  );
}

function Past({ c }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="card mb-2" style={{ padding: 14 }}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}
        style={{ background: "none", border: 0, color: "inherit", cursor: "pointer", font: "inherit", padding: 0, width: "100%", display: "flex", justifyContent: "space-between" }}>
        <strong>{formatDate(c.date)}</strong>
        <span className="small" style={{ color: isReplied(c) ? "#9be39f" : "#b3a493" }}>{isReplied(c) ? "Coach replied" : "Sent – waiting for reply"} {open ? "▲" : "▼"}</span>
      </button>
      {open && (
        <div className="mt-3">
          {c.questions.map((q) => (
            <div key={q.id} className="mb-2">
              <div className="small muted">{q.text}</div>
              <div style={{ whiteSpace: "pre-wrap" }}>{c.answers?.[q.id] || "–"}</div>
            </div>
          ))}
          {isReplied(c) && (
            <div style={{ borderLeft: "3px solid #FF6B1A", paddingLeft: 12, marginTop: 12 }}>
              <div className="small muted">Reply from your coach</div>
              <div style={{ whiteSpace: "pre-wrap" }}>{c.coachReply}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// The client's check-ins: open ones to fill in at the top, answered ones below
export function ClientCheckIn({ uid }) {
  const [list, setList] = useState([]);
  useEffect(
    () =>
      onSnapshot(
        query(collection(db, "checkIns"), where("clientId", "==", uid), where("sent", "==", true)),
        (snap) => setList(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
        () => {},
      ),
    [uid],
  );
  const open = openForClient(list);
  const past = answeredForClient(list);
  if (open.length === 0 && past.length === 0) return null;
  return (
    <div className="mb-4">
      {open.map((c) => <Form key={c.id} c={c} />)}
      {past.length > 0 && (
        <>
          <div className="small muted mb-2">Your check-ins</div>
          {past.slice(0, 5).map((c) => <Past key={c.id} c={c} />)}
        </>
      )}
    </div>
  );
}
