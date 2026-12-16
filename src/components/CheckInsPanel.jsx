import { useEffect, useState } from "react";
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "../firebase";
import { formatDate, todayStr } from "../lib/dates";
import { loadDefaultQuestions } from "../lib/checkinSettings";
import {
  DEFAULT_QUESTIONS,
  MAX_QUESTIONS,
  checkInMailto,
  checkInStatus,
  cleanQuestions,
  copyQuestions,
  isAnswered,
  isSent,
  newQuestionId,
} from "../lib/checkins";
import { Icon } from "./Icon";

const TONE = {
  red: ["rgba(255,140,120,0.15)", "#ffb3a6"],
  amber: ["rgba(255,208,138,0.15)", "#ffd08a"],
  orange: ["rgba(255,107,26,0.2)", "#FF9A4D"],
  green: ["rgba(155,227,159,0.15)", "#9be39f"],
  grey: ["rgba(179,164,147,0.15)", "#b3a493"],
};
export const StatusChip = ({ status }) => (
  <span
    style={{
      background: TONE[status.tone][0],
      color: TONE[status.tone][1],
      borderRadius: 8,
      padding: "3px 10px",
      fontSize: "0.75rem",
      fontWeight: 700,
      whiteSpace: "nowrap",
    }}
  >
    {status.label}
  </span>
);

// Edits a list of questions (used for one check-in and for the saved default)
function QuestionsEditor({ value, onChange }) {
  const set = (i, text) => onChange(value.map((q, j) => (j === i ? { ...q, text } : q)));
  const move = (i, d) => {
    const next = [...value];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  return (
    <div>
      {value.map((q, i) => (
        <div key={q.id} style={{ display: "flex", gap: 6, marginBottom: 6 }}>
          <input
            value={q.text}
            maxLength={200}
            aria-label={`Question ${i + 1}`}
            onChange={(e) => set(i, e.target.value)}
            style={{ flex: 1 }}
          />
          <button type="button" className="btn btn-ghost btn-xs" aria-label="Move up" onClick={() => move(i, -1)}><Icon name="arrowUp" /></button>
          <button type="button" className="btn btn-ghost btn-xs" aria-label="Move down" onClick={() => move(i, 1)}><Icon name="arrowDown" /></button>
          <button type="button" className="btn btn-danger btn-xs" aria-label="Remove question" onClick={() => onChange(value.filter((_, j) => j !== i))}><Icon name="x" /></button>
        </div>
      ))}
      {value.length < MAX_QUESTIONS && (
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange([...value, { id: newQuestionId(), text: "" }])}>
          + Add question
        </button>
      )}
    </div>
  );
}

function CheckInCard({ c, client, coachName, today, busy, onRun, focused = false }) {
  const status = checkInStatus(c, today);
  const [open, setOpen] = useState(status.key === "answered" || focused);
  const [reply, setReply] = useState(c.coachReply || "");
  const [editQ, setEditQ] = useState(null);
  const [date, setDate] = useState(c.date);
  const answered = isAnswered(c);
  const upd = (data) => updateDoc(doc(db, "checkIns", c.id), { ...data, updatedAt: serverTimestamp() });
  const link = window.location.origin;
  const dateLabel = formatDate(c.date);

  return (
    <div id={"ci-card-" + c.id} className="card mb-2" style={{ padding: 14, ...(focused ? { boxShadow: "0 0 0 2px #FF6B1A" } : {}) }}>
      <div className="flex-between">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          style={{ background: "none", border: 0, color: "inherit", cursor: "pointer", textAlign: "left", font: "inherit", padding: 0 }}
        >
          <strong>{dateLabel}</strong> <span className="muted small">{open ? "▲" : "▼"}</span>
        </button>
        <StatusChip status={status} />
      </div>

      {open && (
        <div className="mt-3">
          {!isSent(c) && (
            <div className="mb-3" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <label className="small muted" htmlFor={"ci-d-" + c.id}>Date</label>
              <input id={"ci-d-" + c.id} type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ width: "auto" }} />
              {date && date !== c.date && (
                <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => onRun(() => upd({ date }))}>Change date</button>
              )}
            </div>
          )}

          {answered ? (
            <div className="mb-3">
              {c.questions.map((q) => (
                <div key={q.id} style={{ marginBottom: 10 }}>
                  <div className="small muted">{q.text}</div>
                  <div style={{ whiteSpace: "pre-wrap" }}>{c.answers?.[q.id] || <span className="muted">–</span>}</div>
                </div>
              ))}
            </div>
          ) : editQ ? (
            <div className="mb-3">
              <div className="small muted mb-2">Questions for this check-in only</div>
              <QuestionsEditor value={editQ} onChange={setEditQ} />
              <div className="mt-2" style={{ display: "flex", gap: 8 }}>
                <button type="button" className="btn btn-primary btn-sm" disabled={busy || cleanQuestions(editQ).length === 0}
                  onClick={() => onRun(async () => { await upd({ questions: cleanQuestions(editQ) }); setEditQ(null); })}>Save questions</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditQ(null)}>Cancel</button>
              </div>
            </div>
          ) : (
            <ul className="small muted" style={{ margin: "0 0 12px 18px" }}>
              {c.questions.map((q) => <li key={q.id}>{q.text}</li>)}
            </ul>
          )}

          {answered && (
            <div className="mb-3">
              <label className="small muted" htmlFor={"ci-r-" + c.id}>Your reply to {client.name || "the client"}</label>
              <textarea id={"ci-r-" + c.id} value={reply} maxLength={2000} onChange={(e) => setReply(e.target.value)} placeholder="Write feedback, plan changes or next steps…" />
              <button type="button" className="btn btn-primary btn-sm mt-2" disabled={busy || reply.trim() === (c.coachReply || "").trim() || !reply.trim()}
                onClick={() => onRun(() => upd({ coachReply: reply.trim(), repliedAt: serverTimestamp() }))}>
                {c.coachReply ? "Update reply" : "Save reply"}
              </button>
            </div>
          )}

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {!isSent(c) && (
              <button type="button" className="btn btn-primary btn-sm" disabled={busy}
                onClick={() => onRun(() => upd({ sent: true, sentAt: serverTimestamp() }))}>Send to client</button>
            )}
            {isSent(c) && !answered && (
              <>
                <a className="btn btn-ghost btn-sm" href={checkInMailto({ email: client.email, firstName: (client.name || "").split(" ")[0], coachName, dateLabel, link })}>
                  ✉ Email a reminder
                </a>
                <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => onRun(() => upd({ sent: false, sentAt: null }))}>Unsend</button>
              </>
            )}
            {!answered && !editQ && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditQ(copyQuestions(c.questions))}>Edit questions</button>
            )}
            <button type="button" className="btn btn-danger btn-sm" disabled={busy}
              onClick={() => { if (window.confirm("Delete this check-in?")) onRun(() => deleteDoc(doc(db, "checkIns", c.id))); }}>Delete</button>
          </div>
          {!isSent(c) && <p className="small muted mt-2">The client can fill this in as soon as you send it. They see it at the top of My Plan.</p>}
        </div>
      )}
    </div>
  );
}

// Coach view of one client's check-ins: plan dates, send, read answers, reply
export function CheckInsPanel({ client, profile, authUser, coachName, onPlan, focusId = null }) {
  const today = todayStr();
  const orgId = profile.orgId;
  const [list, setList] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [defaults, setDefaults] = useState(DEFAULT_QUESTIONS);
  const [editDef, setEditDef] = useState(null);

  useEffect(() => {
    const base = [where("orgId", "==", orgId), where("clientId", "==", client.id)];
    const q = profile.role === "coach"
      ? query(collection(db, "checkIns"), ...base, where("coachId", "==", authUser.uid))
      : query(collection(db, "checkIns"), ...base);
    return onSnapshot(q, (snap) => { setList(snap.docs.map((d) => ({ id: d.id, ...d.data() }))); setErr(""); },
      () => setErr("Could not load check-ins. Check your connection and the Firestore rules."));
  }, [orgId, client.id, profile.role, authUser.uid]);

  useEffect(() => {
    loadDefaultQuestions(orgId).then(setDefaults);
  }, [orgId]);

  const run = async (fn) => {
    setBusy(true);
    setErr("");
    try { await fn(); } catch { setErr("Could not save. Check your connection and try again."); }
    setBusy(false);
  };

  const saveDefault = () => run(async () => {
    const qs = cleanQuestions(editDef);
    await setDoc(doc(db, "checkInSettings", orgId), { orgId, questions: qs, updatedAt: serverTimestamp() });
    setDefaults(qs);
    setEditDef(null);
  });

  // Coming from the dashboard: scroll to the check-in that was opened
  const loaded = list !== null;
  useEffect(() => {
    if (!focusId || !loaded) return undefined;
    const t = setTimeout(() => document.getElementById("ci-card-" + focusId)?.scrollIntoView({ behavior: "smooth", block: "center" }), 300);
    return () => clearTimeout(t);
  }, [focusId, loaded]);

  const sorted = [...(list || [])].sort((a, b) => b.date.localeCompare(a.date));
  const open = sorted.filter((c) => !(isAnswered(c) && c.coachReply)).reverse();
  const done = sorted.filter((c) => isAnswered(c) && c.coachReply);

  return (
    <div className="mt-6">
      <div className="flex-between mb-3">
        <h4 style={{ fontFamily: "'Barlow Condensed',sans-serif", fontSize: "1rem", letterSpacing: "0.08em", color: "#8a7a6a" }}>CHECK-INS</h4>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditDef(editDef ? null : copyQuestions(defaults))}>Default questions</button>
          <button type="button" className="btn btn-primary btn-sm" onClick={onPlan}>+ Plan check-ins</button>
        </div>
      </div>

      {err && <div className="card mb-3" style={{ color: "#ff7070", fontSize: "0.85rem" }} role="alert">{err}</div>}

      {editDef && (
        <div className="card mb-3">
          <div className="small muted mb-2">The template every new check-in starts from. Existing check-ins keep their own questions.</div>
          <QuestionsEditor value={editDef} onChange={setEditDef} />
          <div className="mt-2" style={{ display: "flex", gap: 8 }}>
            <button type="button" className="btn btn-primary btn-sm" disabled={busy || cleanQuestions(editDef).length === 0} onClick={saveDefault}>Save as default</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditDef(null)}>Cancel</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditDef(copyQuestions(DEFAULT_QUESTIONS))}>Reset to original</button>
          </div>
        </div>
      )}

      {list === null ? (
        <p className="muted small">Loading…</p>
      ) : sorted.length === 0 ? (
        <p className="muted small">No check-ins yet. Plan a series ahead or add one at a time.</p>
      ) : (
        <>
          {open.map((c) => <CheckInCard key={c.id} focused={c.id === focusId} c={c} client={client} coachName={coachName} today={today} busy={busy} onRun={run} />)}
          {done.length > 0 && <div className="small muted mt-3 mb-2">Completed</div>}
          {done.map((c) => <CheckInCard key={c.id} focused={c.id === focusId} c={c} client={client} coachName={coachName} today={today} busy={busy} onRun={run} />)}
        </>
      )}
    </div>
  );
}
