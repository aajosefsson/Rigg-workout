import { useState } from "react";
import { useClientDocs, saveClientDoc, removeClientDoc } from "../hooks/useClientDocs";
import { cleanNote } from "../lib/clientData";

const when = (n) => {
  const d = n?.toDate ? n.toDate() : null;
  return d ? d.toLocaleDateString("sv-SE") + " " + d.toLocaleTimeString("sv-SE", { hour: "2-digit", minute: "2-digit" }) : "just now";
};

// Private notes about a client. Staff only; the client never sees them.
export function ClientNotes({ client, profile, authUser }) {
  const { items, err } = useClientDocs("clientNotes", client, profile);
  const [text, setText] = useState("");
  const [editId, setEditId] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmId, setConfirmId] = useState(null);

  const submit = async () => {
    const r = cleanNote(text);
    setError(r.error);
    if (!r.ok) return;
    setBusy(true);
    try {
      await saveClientDoc("clientNotes", editId, client, profile, authUser, { text: r.value });
      setText("");
      setEditId(null);
    } catch {
      setError("Could not save the note.");
    }
    setBusy(false);
  };
  const remove = async (id) => {
    try {
      await removeClientDoc("clientNotes", id);
    } catch {
      setError("Could not delete the note.");
    }
    setConfirmId(null);
  };

  if (err) return <div className="card" style={{ color: "#ff7070" }}>{err}</div>;
  if (!items) return <p className="muted small">Loading…</p>;
  const sorted = [...items].sort((a, b) => (b.createdAt?.toMillis?.() ?? Infinity) - (a.createdAt?.toMillis?.() ?? Infinity));

  return (
    <div>
      <div className="cs-sec">
        <h3>{editId ? "Edit note" : "New note"}</h3>
        <p className="cs-note">Private to you and the other coaches and admins. The client cannot see notes.</p>
        <textarea aria-label="Note" style={{ minHeight: 100, width: "100%", boxSizing: "border-box" }} value={text} onChange={(e) => setText(e.target.value)} />
        {error && <p className="small" style={{ color: "#ff7070" }}>{error}</p>}
        <div style={{ marginTop: 12, display: "flex", gap: 8 }}>
          <button className="btn btn-primary" onClick={submit} disabled={busy}>{editId ? "Save changes" : "Add note"}</button>
          {editId && <button className="btn btn-ghost" onClick={() => { setEditId(null); setText(""); }}>Cancel</button>}
        </div>
      </div>
      {sorted.length === 0 && <p className="muted small">No notes yet.</p>}
      {sorted.map((n) => (
        <div key={n.id} className="cs-sec">
          <p className="muted small">{when(n.createdAt)}{n.updatedAt?.toMillis && n.createdAt?.toMillis && n.updatedAt.toMillis() - n.createdAt.toMillis() > 2000 ? " · edited" : ""}</p>
          <p style={{ whiteSpace: "pre-wrap", marginTop: 6 }}>{n.text}</p>
          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <button className="btn btn-ghost btn-sm" onClick={() => { setEditId(n.id); setText(n.text); window.scrollTo?.({ top: 0 }); }}>Edit</button>
            {confirmId === n.id ? (
              <button className="btn btn-danger btn-sm" onClick={() => remove(n.id)}>Confirm delete</button>
            ) : (
              <button className="btn btn-ghost btn-sm" onClick={() => setConfirmId(n.id)}>Delete</button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
