import { useState, useEffect } from "react";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "../firebase";
import { SectionTitle } from "../components/SectionTitle";
import { ProgramPlanner } from "../components/ProgramPlanner";
import { AssignProgram } from "../components/AssignProgram";
import { cleanSession, sortedSessions, trainingOnly } from "../lib/programs";

// ─── PROGRAMS: saved sets of sessions that can be assigned to clients ──────────
export function ProgramsView({ profile, authUser }) {
  const orgId = profile.orgId,
    uid = authUser.uid,
    isAdmin = profile.role === "admin";
  const [programs, setPrograms] = useState([]);
  const [loadErr, setLoadErr] = useState(false);
  const [clients, setClients] = useState([]);
  const [editing, setEditing] = useState(null); // program object, or { sessions: [] } for a new one
  const [assigning, setAssigning] = useState(null);
  const [confirmDel, setConfirmDel] = useState(null);
  const [note, setNote] = useState("");

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, "programs"), where("orgId", "==", orgId)),
      (snap) => {
        setPrograms(
          snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .sort((a, b) => String(a.name).localeCompare(String(b.name), "sv")),
        );
        setLoadErr(false);
      },
      () => setLoadErr(true),
    );
    return unsub;
  }, [orgId]);

  // Clients this person can assign to: all active clients for an admin, own clients for a coach
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const cons = [where("orgId", "==", orgId)];
        if (!isAdmin) cons.push(where("coachId", "==", uid));
        const snap = await getDocs(query(collection(db, "users"), ...cons));
        if (!cancelled)
          setClients(
            snap.docs
              .map((d) => ({ id: d.id, ...d.data() }))
              .filter((u) => u.role === "member" && u.active !== false)
              .sort((a, b) => String(a.name).localeCompare(String(b.name), "sv")),
          );
      } catch {
        if (!cancelled) setClients([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [orgId, uid, isAdmin]);

  const canEdit = (p) => isAdmin || p.createdBy === uid;

  const saveProgram = async (draft) => {
    const data = {
      name: draft.name.trim(),
      description: draft.description.trim(),
      sessions: sortedSessions(draft.sessions).map(cleanSession),
    };
    if (editing.id) {
      await updateDoc(doc(db, "programs", editing.id), {
        ...data,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(collection(db, "programs")), {
        ...data,
        orgId,
        createdBy: uid,
        createdByName: profile.name || authUser.email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    setEditing(null);
    setNote(`Saved "${data.name}".`);
  };

  const remove = async (p) => {
    try {
      await deleteDoc(doc(db, "programs", p.id));
      setConfirmDel(null);
      setNote(`Deleted "${p.name}". Sessions already assigned to clients stay in their plans.`);
    } catch {
      setNote("Could not delete the program.");
    }
  };

  const weeksOf = (p) => Math.max(0, ...p.sessions.map((s) => s.week));

  return (
    <div className="page" style={{ position: "relative", zIndex: 1, maxWidth: "900px" }}>
      <SectionTitle>Programs</SectionTitle>
      <p className="muted small mb-4">
        Build a program once, then assign it to as many clients as you like. Each client gets their own copy of the sessions, so you can adjust one client without changing the others.
      </p>
      <button className="btn btn-primary mb-4" onClick={() => setEditing({ sessions: [] })}>
        + New program
      </button>
      {note && <p className="small mb-3" style={{ color: "#c8bfb0" }}>{note}</p>}
      {loadErr && <p className="small mb-3" style={{ color: "#ff7070" }}>Could not load the programs. Check your connection and the Firestore rules.</p>}
      {!loadErr && programs.length === 0 && <p className="muted">No programs yet. Create your first one.</p>}

      {programs.map((p) => (
        <div key={p.id} className="card mb-3">
          <div className="flex-between" style={{ flexWrap: "wrap", gap: "8px" }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: "1.05rem" }}>{p.name}</div>
              <div className="muted small">
                {trainingOnly(p.sessions).length} session{trainingOnly(p.sessions).length !== 1 ? "s" : ""} · {weeksOf(p)} week{weeksOf(p) !== 1 ? "s" : ""}
                {p.createdByName ? ` · by ${p.createdByName}` : ""}
              </div>
              {p.description && <p className="small mt-2" style={{ color: "#c8bfb0" }}>{p.description}</p>}
            </div>
            <div className="flex gap-2" style={{ flexWrap: "wrap" }}>
              <button className="btn btn-primary btn-sm" onClick={() => setAssigning(p)}>Assign</button>
              {canEdit(p) && (
                <>
                  <button className="btn btn-ghost btn-sm" onClick={() => setEditing(p)}>Edit</button>
                  {confirmDel === p.id ? (
                    <>
                      <button className="btn btn-danger btn-sm" onClick={() => remove(p)}>Confirm delete</button>
                      <button className="btn btn-ghost btn-sm" onClick={() => setConfirmDel(null)}>Keep</button>
                    </>
                  ) : (
                    <button className="btn btn-ghost btn-xs" style={{ color: "#ff7070" }} onClick={() => setConfirmDel(p.id)}>Delete</button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      ))}

      {editing && (
        <ProgramPlanner key={editing.id || "new"} orgId={orgId} program={editing} onSave={saveProgram} onClose={() => setEditing(null)} />
      )}
      {assigning && (
        <AssignProgram program={assigning} clients={clients} profile={profile} authUser={authUser} onClose={() => setAssigning(null)} />
      )}
    </div>
  );
}
