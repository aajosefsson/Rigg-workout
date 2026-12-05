import { useState } from "react";
import { doc, updateDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase";
import { ConsultationForm } from "./ConsultationForm";
import { PROSPECT_STATUS } from "../lib/consultation";

// A person who is not a client yet: contact details, the consultation, and a shortcut to invite them
export function ProspectProfile({ prospect, authUser, onBack, onInvite, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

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
      <button className="btn btn-ghost btn-sm mb-3" onClick={onBack}>← All clients</button>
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
          <button className="btn btn-primary btn-sm" onClick={() => onInvite(prospect)} disabled={!prospect.email}
            title={prospect.email ? "" : "Add an email address first"}>Invite as client</button>
          {prospect.status === "archived" ? (
            <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setStatus("new")}>Restore</button>
          ) : (
            <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setStatus("archived")}>Archive</button>
          )}
        </div>
      </div>
      {err && <p className="small mb-3" style={{ color: "#ff7070" }}>{err}</p>}
      <ConsultationForm subjectId={prospect.id} subjectType="prospect" orgId={prospect.orgId} coachId={prospect.coachId} authUser={authUser} />
    </div>
  );
}
