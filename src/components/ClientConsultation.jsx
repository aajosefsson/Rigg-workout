import { useEffect, useState } from "react";
import { doc, getDoc, getDocs, setDoc, collection, query, where, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase";
import { ConsultationForm } from "./ConsultationForm";

// A client's consultation. If the person was a prospect first, offers to bring that consultation over.
export function ClientConsultation({ client, profile, authUser }) {
  const [candidate, setCandidate] = useState(null); // { prospect, data }
  const [formKey, setFormKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const email = String(client.email || "").trim().toLowerCase();

  useEffect(() => {
    let off = false;
    (async () => {
      try {
        const mine = await getDoc(doc(db, "consultations", client.id));
        if (mine.exists() || !email) return;
        const cons = [where("orgId", "==", profile.orgId), where("emailLower", "==", email)];
        if (profile.role === "coach") cons.push(where("coachId", "==", authUser.uid));
        const found = await getDocs(query(collection(db, "prospects"), ...cons));
        for (const d of found.docs) {
          const c = await getDoc(doc(db, "consultations", d.id));
          if (c.exists() && !off) {
            setCandidate({ prospect: { id: d.id, ...d.data() }, data: c.data() });
            return;
          }
        }
      } catch {
        /* the import is optional; ignore */
      }
    })();
    return () => { off = true; };
  }, [client.id, email, profile.orgId, profile.role, authUser.uid]);

  const doImport = async () => {
    setBusy(true);
    setMsg("");
    try {
      const d = candidate.data;
      await setDoc(doc(db, "consultations", client.id), {
        orgId: profile.orgId,
        coachId: client.coachId,
        subjectType: "client",
        subjectId: client.id,
        answers: d.answers || {},
        athlete: !!d.athlete,
        sports: d.sports || [],
        completed: !!d.completed,
        ...(d.template ? { template: d.template, templateId: d.templateId || "default", templateName: d.templateName || "" } : {}),
        updatedAt: serverTimestamp(),
        updatedBy: authUser.uid,
      });
      setCandidate(null);
      setFormKey((k) => k + 1);
    } catch {
      setMsg("Could not import the consultation.");
    }
    setBusy(false);
  };

  return (
    <div>
      {candidate && (
        <div className="cs-import">
          <span>
            {candidate.prospect.name} had a consultation as a prospect. Bring it into this profile?
          </span>
          <button className="btn btn-primary btn-sm" onClick={doImport} disabled={busy}>
            {busy ? "Importing…" : "Import consultation"}
          </button>
          {msg && <span style={{ color: "#ff7070" }}>{msg}</span>}
        </div>
      )}
      <ConsultationForm
        key={formKey}
        subjectId={client.id}
        subjectType="client"
        orgId={profile.orgId}
        coachId={client.coachId}
        authUser={authUser}
        profile={profile}
      />
    </div>
  );
}
