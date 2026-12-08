import { useState } from "react";
import { doc, updateDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase";
import { ConsultationForm } from "./ConsultationForm";
import { PROSPECT_STATUS, cleanProspect } from "../lib/consultation";
import { Icon } from "./Icon";

// A person who is not a client yet: contact details, the consultation, and a shortcut to invite them
export function ProspectProfile({ prospect, profile, authUser, onBack, onInvite, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({});
  const [errors, setErrors] = useState({});

  const startEdit = () => {
    setForm({ name: prospect.name || "", email: prospect.email || "", phone: prospect.phone || "", note: prospect.note || "" });
    setErrors({});
    setEditing(true);
  };
  const saveEdit = async () => {
    const r = cleanProspect(form);
    setErrors(r.errors);
    if (!r.ok) return;
    setBusy(true);
    setErr("");
    try {
      await updateDoc(doc(db, "prospects", prospect.id), { ...r.value, updatedAt: serverTimestamp(), updatedBy: authUser.uid });
      setEditing(false);
      onChanged?.();
    } catch {
      setErr("Could not save the details.");
    }
    setBusy(false);
  };

  const setStatus = async (status) => {
    setBusy(true);
    setErr("");
    try {
      await updateDoc(doc(db, "prospects", prospect.id), { status, updatedAt: serverTimestamp(), updatedBy: authUser.uid });
      onChanged?.();
    } catch {
      setErr("Could not update the prospect.");
    }
    setBusy(false);
  };

  return (
    <div className="page" style={{ position: "relative", zIndex: 1, maxWidth: "900px" }}>
      <button className="btn btn-ghost btn-sm mb-3" onClick={onBack}><Icon name="caretLeft" /> All clients</button>
      <div className="cp-head">
        <div>
          <h1 className="cp-name">{prospect.name}</h1>
          <p className="muted small">
            Prospect · {PROSPECT_STATUS[prospect.status] || "New"}
            {prospect.email ? ` · ${prospect.email}` : ""}
            {prospect.phone ? ` · ${prospect.phone}` : ""}
          </p>
          {prospect.note && <p className="small" style={{ marginTop: 4 }}>{prospect.note}</p>}
        </div>
        <div className="flex" style={{ gap: 8, flexWrap: "wrap" }}>
          <button className="btn btn-ghost btn-sm" onClick={startEdit}>Edit details</button>
          <button className="btn btn-primary btn-sm" onClick={() => onInvite(prospect)} disabled={!prospect.email}
            title={prospect.email ? "" : "Add an email address first"}>Invite as client</button>
          {prospect.status === "archived" ? (
            <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setStatus("new")}>Restore</button>
          ) : (
            <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setStatus("archived")}>Archive</button>
          )}
        </div>
      </div>
      {editing && (
        <div className="card mb-4">
          <div className="grid-2">
            {[["name", "Name"], ["email", "Email (needed to invite)"], ["phone", "Phone"], ["note", "Note"]].map(([k, label]) => (
              <div key={k}>
                <label htmlFor={"pe-" + k}>{label}</label>
                <input id={"pe-" + k} value={form[k] || ""} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
                {errors[k] && <p className="small" style={{ color: "#ff7070" }}>{errors[k]}</p>}
              </div>
            ))}
          </div>
          <div style={{ marginTop: 12, display: "flex", gap: 8 }}>
            <button className="btn btn-primary btn-sm" onClick={saveEdit} disabled={busy}>Save</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </div>
      )}
      {err && <p className="small mb-3" style={{ color: "#ff7070" }}>{err}</p>}
      <ConsultationForm subjectId={prospect.id} subjectType="prospect" orgId={prospect.orgId} coachId={prospect.coachId} authUser={authUser} profile={profile} />
    </div>
  );
}
