import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { addDoc, collection, doc, getDoc, getDocs, query, serverTimestamp, where } from "firebase/firestore";
import { db } from "../firebase";
import { addDays, formatDate, todayStr } from "../lib/dates";
import { DEFAULT_QUESTIONS, cleanQuestions, copyQuestions, newDatesOnly, planDates } from "../lib/checkins";

export async function loadDefaultQuestions(orgId) {
  try {
    const s = await getDoc(doc(db, "checkInSettings", orgId));
    const qs = s.exists() ? cleanQuestions(s.data().questions) : [];
    return qs.length ? qs : DEFAULT_QUESTIONS;
  } catch {
    return DEFAULT_QUESTIONS;
  }
}

// Plan a series of check-ins for one or several clients at once. Nothing is sent – the coach sends each one later.
export function PlanCheckInsDialog({ clients, preselected = [], profile, authUser, onClose }) {
  const orgId = profile.orgId;
  const today = todayStr();
  const [picked, setPicked] = useState(new Set(preselected));
  const [first, setFirst] = useState(addDays(today, 7));
  const [count, setCount] = useState(4);
  const [every, setEvery] = useState(1);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(null);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const toggle = (id) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const dates = planDates(first, count, every);
  const chosen = clients.filter((c) => picked.has(c.id));

  const create = async () => {
    setBusy(true);
    setErr("");
    try {
      const qs = copyQuestions(await loadDefaultQuestions(orgId));
      let made = 0;
      for (const c of chosen) {
        const base = [where("orgId", "==", orgId), where("clientId", "==", c.id)];
        const q = profile.role === "coach"
          ? query(collection(db, "checkIns"), ...base, where("coachId", "==", authUser.uid))
          : query(collection(db, "checkIns"), ...base);
        const have = (await getDocs(q)).docs.map((d) => d.data());
        for (const date of newDatesOnly(dates, have)) {
          await addDoc(collection(db, "checkIns"), {
            orgId, clientId: c.id, coachId: c.coachId, date,
            sent: false, sentAt: null, questions: qs, answers: {},
            answeredAt: null, coachReply: "", repliedAt: null,
            createdBy: authUser.uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
          });
          made++;
        }
      }
      setDone(made);
    } catch {
      setErr("Could not save all check-ins. Check your connection and try again – dates that already exist are skipped.");
    }
    setBusy(false);
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Plan check-ins"
      onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}
      style={{ position: "fixed", inset: 0, zIndex: 300, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
    >
      <div className="card" style={{ width: "100%", maxWidth: 560, maxHeight: "90vh", overflowY: "auto", background: "#1f130a", border: "1px solid rgba(255,107,26,0.25)" }}>
        <div className="flex-between mb-3">
          <h3 style={{ fontSize: "1.3rem", color: "#FF6B1A" }}>Plan check-ins</h3>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>Close</button>
        </div>

        {done !== null ? (
          <>
            <p className="mb-3" style={{ color: "#9be39f" }}>
              {done} check-in{done === 1 ? "" : "s"} planned for {chosen.length} client{chosen.length === 1 ? "" : "s"}.
              {done === 0 && " Those dates already existed."}
            </p>
            <p className="small muted mb-3">Nothing is sent yet. Open a client and press Send on each check-in when it is time.</p>
            <button type="button" className="btn btn-primary" onClick={onClose}>Done</button>
          </>
        ) : (
          <>
            <fieldset style={{ border: 0, padding: 0, margin: 0 }} className="mb-3">
              <legend className="small muted mb-2">Clients</legend>
              <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                <button type="button" className="btn btn-ghost btn-xs" onClick={() => setPicked(new Set(clients.map((c) => c.id)))}>Select all</button>
                <button type="button" className="btn btn-ghost btn-xs" onClick={() => setPicked(new Set())}>Clear</button>
              </div>
              <div style={{ maxHeight: 220, overflowY: "auto", border: "1px solid #3f2c1f", borderRadius: 10 }}>
                {clients.map((c) => (
                  <label key={c.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", minHeight: 44, cursor: "pointer", borderBottom: "1px solid #2f2016" }}>
                    <input type="checkbox" checked={picked.has(c.id)} onChange={() => toggle(c.id)} style={{ width: 18, height: 18 }} />
                    <span>{c.name || c.email}</span>
                  </label>
                ))}
                {clients.length === 0 && <p className="muted small" style={{ padding: 12 }}>No clients yet.</p>}
              </div>
            </fieldset>

            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }} className="mb-2">
              <div><label className="small muted" htmlFor="pc-first">First check-in</label><input id="pc-first" type="date" value={first} onChange={(e) => setFirst(e.target.value)} /></div>
              <div><label className="small muted" htmlFor="pc-count">How many</label><input id="pc-count" type="number" min={1} max={26} value={count} onChange={(e) => setCount(e.target.value)} style={{ width: 80 }} /></div>
              <div><label className="small muted" htmlFor="pc-every">Every</label>
                <select id="pc-every" value={every} onChange={(e) => setEvery(e.target.value)}>
                  {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n === 1 ? "week" : `${n} weeks`}</option>)}
                </select></div>
            </div>
            <p className="small muted mb-3">
              {dates.length ? dates.map((d) => formatDate(d).slice(0, -5)).join(" · ") : "Choose a date"}
            </p>
            {err && <div role="alert" className="mb-2" style={{ color: "#ff7070", fontSize: "0.85rem" }}>{err}</div>}
            <button type="button" className="btn btn-primary" disabled={busy || chosen.length === 0 || dates.length === 0 || !first} onClick={create}>
              {busy ? "Planning…" : `Plan for ${chosen.length} client${chosen.length === 1 ? "" : "s"}`}
            </button>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
