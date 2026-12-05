import { useState } from "react";
import { useClientDocs, saveClientDoc, removeClientDoc } from "../hooks/useClientDocs";
import { cleanGoal, daysLeftText, sortGoals, todayStr, GOAL_STATUS } from "../lib/clientData";

const EMPTY = { title: "", targetDate: "", note: "" };

export function ClientGoals({ client, profile, authUser }) {
  const { items, err } = useClientDocs("clientGoals", client, profile);
  const [form, setForm] = useState(EMPTY);
  const [editId, setEditId] = useState(null);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [confirmId, setConfirmId] = useState(null);
  const today = todayStr();

  const submit = async () => {
    const r = cleanGoal({ ...form, status: editId ? items.find((g) => g.id === editId)?.status : "active" });
    setErrors(r.errors);
    if (!r.ok) return;
    setBusy(true);
    setMsg("");
    try {
      await saveClientDoc("clientGoals", editId, client, profile, authUser, r.value);
      setForm(EMPTY);
      setEditId(null);
    } catch {
      setMsg("Could not save the goal.");
    }
    setBusy(false);
  };
  const setStatus = async (g, status) => {
    setMsg("");
    try {
      await saveClientDoc("clientGoals", g.id, client, profile, authUser, { status });
    } catch {
      setMsg("Could not update the goal.");
    }
  };
  const remove = async (g) => {
    try {
      await removeClientDoc("clientGoals", g.id);
    } catch {
      setMsg("Could not delete the goal.");
    }
    setConfirmId(null);
  };
  const edit = (g) => {
    setEditId(g.id);
    setForm({ title: g.title, targetDate: g.targetDate || "", note: g.note || "" });
    setErrors({});
  };

  if (err) return <div className="card" style={{ color: "#ff7070" }}>{err}</div>;
  if (!items) return <p className="muted small">Loading…</p>;

  return (
    <div>
      <div className="cs-sec">
        <h3>{editId ? "Edit goal" : "New goal"}</h3>
        <p className="cs-note">Short and concrete. Add a date so it can be followed up.</p>
        <div className="cs-q">
          <label htmlFor="g-title">Goal</label>
          <input id="g-title" style={{ width: "100%", boxSizing: "border-box" }} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          {errors.title && <p className="small" style={{ color: "#ff7070" }}>{errors.title}</p>}
        </div>
        <div className="cs-q">
          <label htmlFor="g-date">Target date (optional)</label>
          <input id="g-date" type="date" value={form.targetDate} onChange={(e) => setForm({ ...form, targetDate: e.target.value })} />
          {errors.targetDate && <p className="small" style={{ color: "#ff7070" }}>{errors.targetDate}</p>}
        </div>
        <div className="cs-q">
          <label htmlFor="g-note">Note (optional)</label>
          <textarea id="g-note" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          {errors.note && <p className="small" style={{ color: "#ff7070" }}>{errors.note}</p>}
        </div>
        <div style={{ marginTop: 14, display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="btn btn-primary" onClick={submit} disabled={busy}>{editId ? "Save changes" : "Add goal"}</button>
          {editId && <button className="btn btn-ghost" onClick={() => { setEditId(null); setForm(EMPTY); setErrors({}); }}>Cancel</button>}
        </div>
        {msg && <p className="small" style={{ color: "#ff7070", marginTop: 8 }}>{msg}</p>}
      </div>

      {items.length === 0 && <p className="muted small">No goals yet. The consultation's goal section is a good starting point.</p>}
      {sortGoals(items).map((g) => (
        <div key={g.id} className="cs-sec" style={{ opacity: g.status === "dropped" ? 0.6 : 1 }}>
          <div className="flex-between" style={{ gap: 12, alignItems: "flex-start" }}>
            <div style={{ minWidth: 0 }}>
              <h3 style={{ marginBottom: 2, textDecoration: g.status === "dropped" ? "line-through" : "none" }}>{g.title}</h3>
              <p className="muted small">
                {GOAL_STATUS[g.status]}
                {g.targetDate ? ` · ${g.targetDate}` : ""}
                {g.status === "active" && g.targetDate ? ` · ${daysLeftText(g.targetDate, today)}` : ""}
              </p>
              {g.note && <p className="small" style={{ marginTop: 6, whiteSpace: "pre-wrap" }}>{g.note}</p>}
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
            {g.status === "active" ? (
              <>
                <button className="btn btn-primary btn-sm" onClick={() => setStatus(g, "achieved")}>Mark achieved</button>
                <button className="btn btn-ghost btn-sm" onClick={() => setStatus(g, "dropped")}>Drop</button>
              </>
            ) : (
              <button className="btn btn-ghost btn-sm" onClick={() => setStatus(g, "active")}>Reopen</button>
            )}
            <button className="btn btn-ghost btn-sm" onClick={() => edit(g)}>Edit</button>
            {confirmId === g.id ? (
              <button className="btn btn-danger btn-sm" onClick={() => remove(g)}>Confirm delete</button>
            ) : (
              <button className="btn btn-ghost btn-sm" onClick={() => setConfirmId(g.id)}>Delete</button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
