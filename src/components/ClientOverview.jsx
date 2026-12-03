import { useEffect, useState } from "react";
import { doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import "../dashboard.css";
import { ageOn, cleanFacts } from "../lib/clientProfile";
import { FLAG_LABEL, buildDashboard, dayLabel, niceDate } from "../lib/dashboard";

const TONE = { "no-plan": "dash-red", "plan-ended": "dash-red", "plan-ending": "dash-amber", comment: "dash-orange", "no-activity": "dash-amber" };
const GO = { "no-plan": ["plan", "Plan sessions"], "plan-ended": ["plan", "Extend plan"], "plan-ending": ["plan", "Extend plan"], comment: ["results", "Read results"], "no-activity": ["results", "See results"] };

// The first page of a client: facts (age, height, weight), how things stand and what needs attention
export function ClientOverview({ client, workouts, today, orgId, onSection }) {
  const [facts, setFacts] = useState(null); // null = loading
  const [edit, setEdit] = useState(null);
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(
    () =>
      onSnapshot(
        doc(db, "clientProfiles", client.id),
        (s) => setFacts(s.exists() ? s.data() : {}),
        () => {
          setFacts({});
          setMsg("Could not load the client's details. Check the Firestore rules.");
        },
      ),
    [client.id],
  );

  const row = buildDashboard({ clients: [client], workouts, today }).rows[0];
  const age = ageOn(facts?.birthDate, today);

  const startEdit = () => {
    setMsg("");
    setErrors({});
    setEdit({ birthDate: facts?.birthDate || "", heightCm: facts?.heightCm ?? "", weightKg: facts?.weightKg ?? "" });
  };
  const save = async () => {
    const r = cleanFacts(edit, today);
    setErrors(r.errors);
    if (!r.ok) return;
    setBusy(true);
    try {
      await setDoc(doc(db, "clientProfiles", client.id), {
        orgId,
        clientId: client.id,
        coachId: client.coachId,
        ...r.value,
        updatedAt: serverTimestamp(),
        updatedBy: auth.currentUser?.uid || "",
      });
      setEdit(null);
      setMsg("Saved.");
    } catch {
      setMsg("Could not save. Check your connection and permissions.");
    }
    setBusy(false);
  };

  const fact = (label, value, sub) => (
    <div className="cp-fact">
      <div className="cp-fact-label">{label}</div>
      <div className="cp-fact-value">{value ?? "–"}</div>
      {sub && <div className="cp-fact-sub">{sub}</div>}
    </div>
  );

  const planText = !row ? "–" : row.plan === "none" ? "No plan" : row.plan === "ended" ? "Ended" : row.daysLeft === 0 ? "Today" : `${row.daysLeft} days`;
  const tiles = row && [
    { label: "Last result", value: row.last ? dayLabel(row.last.date, today) : "–", sub: row.last ? row.last.title || "Session" : "Nothing logged yet" },
    { label: "Next session", value: row.next ? dayLabel(row.next.date, today) : "–", sub: row.next ? row.next.title || "Session" : "Nothing planned" },
    { label: "Plan ends in", value: planText, sub: row.lastPlanned ? niceDate(row.lastPlanned) : "" },
    { label: "Last 4 weeks", value: `${row.consistency.done}/${row.consistency.planned}`, sub: "sessions logged" },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <section className="dash-card" aria-label="Client details">
        <div className="dash-card-head">
          <h2>Details</h2>
          {!edit && facts !== null && (
            <button type="button" className="dash-link" onClick={startEdit}>Edit</button>
          )}
        </div>
        {facts === null ? (
          <p className="dash-empty">Loading…</p>
        ) : edit ? (
          <>
            <div className="cp-facts">
              {[
                ["birthDate", "Birth date", "date"],
                ["heightCm", "Height (cm)", "text"],
                ["weightKg", "Weight (kg)", "text"],
              ].map(([k, label, type]) => (
                <div key={k}>
                  <label className="small muted" htmlFor={"cp-" + k}>{label}</label>
                  <input id={"cp-" + k} type={type} inputMode={type === "text" ? "decimal" : undefined} value={edit[k]} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} aria-invalid={!!errors[k]} />
                  {errors[k] && <div role="alert" style={{ color: "#ff7070", fontSize: "0.8rem" }}>{errors[k]}</div>}
                </div>
              ))}
            </div>
            <div className="mt-3" style={{ display: "flex", gap: 8 }}>
              <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save"}</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEdit(null)}>Cancel</button>
            </div>
          </>
        ) : (
          <div className="cp-facts">
            {fact("Age", age, facts.birthDate || "Add a birth date")}
            {fact("Height", facts.heightCm ? `${facts.heightCm} cm` : null)}
            {fact("Weight", facts.weightKg ? `${facts.weightKg} kg` : null)}
          </div>
        )}
        {msg && <p className="small mt-2" style={{ color: msg === "Saved." ? "#9be39f" : "#ff7070" }}>{msg}</p>}
      </section>

      {tiles && (
        <div className="dash-tiles" style={{ marginBottom: 0 }}>
          {tiles.map((t) => (
            <div key={t.label} className="dash-tile" style={{ cursor: "default" }}>
              <div className="dash-tile-label">{t.label}</div>
              <div className="dash-tile-value">{t.value}</div>
              <div className="dash-tile-sub" style={{ marginLeft: 0 }}>{t.sub}</div>
            </div>
          ))}
        </div>
      )}

      <section className="dash-card dash-card-attn" aria-label="Needs attention">
        <div className="dash-card-head"><h2>Needs attention</h2></div>
        {!row || row.flags.length === 0 ? (
          <p className="dash-empty">Nothing needs your attention right now.</p>
        ) : (
          <div className="dash-list">
            {row.flags.map((f) => (
              <div className="dash-attn-row" key={f.type}>
                <span className={"dash-chip " + TONE[f.type]}>{FLAG_LABEL[f.type]}</span>
                <div className="dash-who"><div className="dash-sub">{f.detail}</div></div>
                <button type="button" className="dash-btn" onClick={() => onSection(GO[f.type][0])}>{GO[f.type][1]}</button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
