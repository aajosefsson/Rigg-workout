import { useState, useEffect } from "react";
import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";
import { db } from "../firebase";
import { addDays, formatDate, getMondayOfWeek, todayStr } from "../lib/dates";
import { cleanSession, newId, planAssignment } from "../lib/programs";

const CHUNK = 5;

// Copies a program's sessions into the plans of the chosen clients, starting on a Monday.
export function AssignProgram({ program, clients, profile, authUser, onClose }) {
  const orgId = profile.orgId;
  const [picked, setPicked] = useState([]);
  const [search, setSearch] = useState("");
  const [start, setStart] = useState(() => addDays(getMondayOfWeek(todayStr()), 7));
  const [existing, setExisting] = useState({}); // clientId -> [{ date }] | "error"
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null); // [{ name, made, failed, skipped }]

  // Load each picked client's current sessions once, to find days that are already full
  useEffect(() => {
    picked
      .filter((id) => !(id in existing))
      .forEach(async (id) => {
        try {
          const cons = [where("orgId", "==", orgId), where("clientId", "==", id)];
          if (profile.role === "coach") cons.push(where("coachId", "==", authUser.uid));
          const snap = await getDocs(query(collection(db, "clientWorkouts"), ...cons));
          setExisting((m) => ({ ...m, [id]: snap.docs.map((d) => ({ date: d.data().date })) }));
        } catch {
          setExisting((m) => ({ ...m, [id]: "error" }));
        }
      });
  }, [picked, existing, orgId, profile.role, authUser.uid]);

  const toggle = (id) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const shown = clients.filter((c) =>
    String(c.name || "").toLowerCase().includes(search.trim().toLowerCase()),
  );
  const monday = /^\d{4}-\d{2}-\d{2}$/.test(start) ? getMondayOfWeek(start) : "";
  const plans = {};
  picked.forEach((id) => {
    if (Array.isArray(existing[id]) && monday)
      plans[id] = planAssignment(program, monday, existing[id]);
  });
  const ready =
    monday &&
    picked.length > 0 &&
    picked.every((id) => plans[id] && plans[id].ok.length > 0);

  const assign = async () => {
    setBusy(true);
    const out = [];
    for (const id of picked) {
      const client = clients.find((c) => c.id === id);
      const plan = plans[id];
      const assignmentId = newId();
      let made = 0,
        failed = 0;
      for (let i = 0; i < plan.ok.length; i += CHUNK) {
        const results = await Promise.allSettled(
          plan.ok.slice(i, i + CHUNK).map(({ session, date }) => {
            const s = cleanSession(session);
            return setDoc(doc(collection(db, "clientWorkouts")), {
              date,
              title: s.title,
              blocks: s.blocks,
              ...(s.rest ? { rest: true, restNote: s.restNote } : {}),
              orgId,
              clientId: client.id,
              coachId: client.coachId,
              createdBy: authUser.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
              assignmentId,
              programId: program.id,
              programName: program.name,
            });
          }),
        );
        results.forEach((r) => (r.status === "fulfilled" ? made++ : failed++));
      }
      out.push({ name: client.name, made, failed, skipped: plan.conflicts.length });
    }
    setResult(out);
    setBusy(false);
  };

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="modal-inner">
        <div className="modal-header flex-between">
          <h3 style={{ color: "#FF6B1A" }}>Assign · {program.name}</h3>
          <button className="btn btn-ghost btn-sm" onClick={onClose} disabled={busy}>
            Close
          </button>
        </div>
        <div className="modal-body">
          {result ? (
            <div>
              <p className="mb-3">Done. The sessions are in the clients' plans now.</p>
              {result.map((r) => (
                <p key={r.name} className="small" style={{ color: r.failed ? "#ff9c9c" : "#c8bfb0" }}>
                  <strong>{r.name}:</strong> {r.made} session{r.made !== 1 ? "s" : ""} added
                  {r.skipped ? `, ${r.skipped} skipped (day already full)` : ""}
                  {r.failed ? `, ${r.failed} could not be saved. Open the client and remove this program, then assign again.` : ""}
                </p>
              ))}
              <button className="btn btn-primary mt-3" onClick={onClose}>OK</button>
            </div>
          ) : (
            <>
              <div className="mb-3">
                <label htmlFor="as-start">Week 1 starts</label>
                <input id="as-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
                {monday && (
                  <p className="muted small mt-2">
                    Week 1 begins on {formatDate(monday)} (the Monday of that week).
                  </p>
                )}
              </div>

              <div className="flex-between mb-2">
                <div className="muted small" style={{ fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  Clients ({picked.length} chosen)
                </div>
                <input aria-label="Search clients" placeholder="Search…" value={search} onChange={(e) => setSearch(e.target.value)} style={{ maxWidth: "180px" }} />
              </div>
              {clients.length === 0 && <p className="muted small">No active clients yet.</p>}
              {shown.map((c) => {
                const plan = plans[c.id];
                const on = picked.includes(c.id);
                return (
                  <div key={c.id} className="card mb-2" style={{ padding: "8px 14px" }}>
                    <label style={{ display: "flex", gap: "10px", alignItems: "center", cursor: "pointer", margin: 0 }}>
                      <input type="checkbox" checked={on} onChange={() => toggle(c.id)} style={{ width: "auto" }} />
                      <span style={{ flex: 1, fontWeight: 600 }}>{c.name}</span>
                    </label>
                    {on && existing[c.id] === "error" && (
                      <p className="small mt-2" style={{ color: "#ff7070" }}>Could not check this client's plan. Untick and try again.</p>
                    )}
                    {on && !existing[c.id] && <p className="muted small mt-2">Checking…</p>}
                    {on && plan && (
                      <p className="small mt-2" style={{ color: plan.ok.length ? "#c8bfb0" : "#ff9c9c" }}>
                        {plan.ok.length} session{plan.ok.length !== 1 ? "s" : ""} added, {formatDate(plan.items[0].date)} to {formatDate(plan.lastDate)}.
                        {plan.conflicts.length > 0 &&
                          ` ${plan.conflicts.length} skipped because the day already has 2 sessions (${plan.conflicts.map((i) => i.date).join(", ")}).`}
                      </p>
                    )}
                  </div>
                );
              })}

              <p className="muted small mt-3">
                The sessions are copied into each client's plan. You can change them one by one afterwards without affecting the program or other clients.
              </p>
              <div className="flex gap-2 mt-3" style={{ justifyContent: "flex-end" }}>
                <button className="btn btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
                <button className="btn btn-primary" disabled={!ready || busy} onClick={assign}>
                  {busy ? "Assigning…" : `Assign to ${picked.length || ""} client${picked.length === 1 ? "" : "s"}`}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
