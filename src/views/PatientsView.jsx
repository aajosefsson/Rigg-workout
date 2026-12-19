import { useState, useEffect } from "react";
import {
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  getDocs,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";
import { db } from "../firebase";
import {
  makeCode,
  looksLikeEmail,
  inviteMailto,
} from "../lib/invites";
import { SectionTitle } from "../components/SectionTitle";
import { NO_HEALTH_DATA_TEXT, inviteExpiryMs } from "../lib/rehab";

// ─── PATIENTS (for physiotherapists, and for admins who see everyone) ──────────
export function PatientsView({ profile, authUser, org }) {
  const myRole = profile.role,
    orgId = profile.orgId,
    uid = authUser.uid;
  const isAdmin = myRole === "admin";
  const [patients, setPatients] = useState([]);
  const [physios, setPhysios] = useState([]);
  const [invites, setInvites] = useState([]);
  const [loadedAt, setLoadedAt] = useState(0);
  const [loadErr, setLoadErr] = useState("");
  const [tick, setTick] = useState(0);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [physioId, setPhysioId] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [created, setCreated] = useState(null);
  const [confirmId, setConfirmId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [pendingPhysio, setPendingPhysio] = useState({});
  const [showInactive, setShowInactive] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const pCons = [where("orgId", "==", orgId), where("role", "==", "patient")];
        if (!isAdmin) pCons.push(where("coachId", "==", uid));
        const iq = isAdmin
          ? query(collection(db, "invites"), where("orgId", "==", orgId))
          : query(
              collection(db, "invites"),
              where("orgId", "==", orgId),
              where("createdBy", "==", uid),
            );
        const jobs = [
          getDocs(query(collection(db, "users"), ...pCons)),
          getDocs(iq),
        ];
        if (isAdmin)
          jobs.push(
            getDocs(
              query(
                collection(db, "users"),
                where("orgId", "==", orgId),
                where("role", "==", "physio"),
              ),
            ),
          );
        const [ps, is, phs] = await Promise.all(jobs);
        if (cancelled) return;
        setPatients(ps.docs.map((d) => ({ id: d.id, ...d.data() })));
        setInvites(
          is.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .filter((i) => i.role === "patient"),
        );
        if (phs) setPhysios(phs.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoadedAt(Date.now());
        setLoadErr("");
      } catch {
        if (!cancelled)
          setLoadErr(
            "Could not load patients. Check your connection and the Firestore rules.",
          );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAdmin, orgId, uid, tick]);

  const activePhysios = physios.filter((p) => p.active !== false);
  const chosenPhysio = isAdmin ? physioId || activePhysios[0]?.id || "" : uid;
  const nameOfPhysio = (id) =>
    id === uid ? profile.name || "me" : physios.find((p) => p.id === id)?.name || "—";
  const active = patients.filter((p) => p.active !== false);
  const inactive = patients.filter((p) => p.active === false);
  const physioOk = (id) => activePhysios.some((p) => p.id === id);
  const orphaned = isAdmin ? active.filter((p) => !physioOk(p.coachId)) : [];
  const pending = invites.filter(
    (i) => !i.used && i.expiresAt?.toMillis && i.expiresAt.toMillis() > loadedAt,
  );
  const fmt = (ts) =>
    ts?.toMillis ? new Date(ts.toMillis()).toLocaleDateString("en-GB") : "";
  const linkFor = (code) => `${window.location.origin}/?invite=${code}`;

  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      setMsg("Copied to clipboard.");
    } catch {
      window.prompt("Copy this link:", text);
    }
  };

  const createInvite = async () => {
    setMsg("");
    const fn = firstName.trim(),
      ln = lastName.trim(),
      em = email.trim().toLowerCase();
    if (!fn || !ln) {
      setMsg("Enter the patient's first and last name.");
      return;
    }
    if (!looksLikeEmail(em)) {
      setMsg("Enter a valid email address.");
      return;
    }
    if (!chosenPhysio) {
      setMsg("Invite a physio first (Clients tab), then you can add patients.");
      return;
    }
    if (patients.some((p) => (p.email || "").toLowerCase() === em)) {
      setMsg("A patient with that email already has an account.");
      return;
    }
    if (
      pending.some((i) => (i.inviteeEmail || "").toLowerCase() === em)
    ) {
      setMsg("There is already a pending invite for that email. Use its Email or Copy link button below.");
      return;
    }
    setBusy(true);
    try {
      const code = makeCode();
      await setDoc(doc(db, "invites", code), {
        orgId,
        orgName: org?.name || orgId,
        role: "patient",
        coachId: chosenPhysio,
        createdBy: uid,
        createdByName: profile.name || authUser.email,
        createdAt: serverTimestamp(),
        expiresAt: Timestamp.fromMillis(inviteExpiryMs()),
        used: false,
        inviteeFirstName: fn,
        inviteeLastName: ln,
        inviteeName: `${fn} ${ln}`,
        inviteeEmail: em,
      });
      setCreated({ code, name: `${fn} ${ln}`, firstName: fn, email: em });
      setFirstName("");
      setLastName("");
      setEmail("");
      setTick((t) => t + 1);
    } catch {
      setMsg("Could not create the invite. Check your permissions and try again.");
    }
    setBusy(false);
  };

  const mailtoFor = (inv, code) =>
    inviteMailto({
      email: inv.email ?? inv.inviteeEmail,
      firstName: inv.firstName ?? inv.inviteeFirstName,
      orgName: org?.name || orgId,
      inviterName: profile.name || authUser.email,
      role: "patient",
      link: linkFor(code),
    });

  const revoke = async (code) => {
    try {
      await deleteDoc(doc(db, "invites", code));
      setMsg("Invite revoked.");
      if (created?.code === code) setCreated(null);
      setTick((t) => t + 1);
    } catch {
      setMsg("Could not revoke the invite.");
    }
  };

  const setActive = async (p, on) => {
    setBusyId(p.id);
    setMsg("");
    try {
      await updateDoc(doc(db, "users", p.id), {
        active: on,
        statusChangedAt: serverTimestamp(),
        statusChangedBy: uid,
      });
      setConfirmId(null);
      setMsg(on ? `${p.name} has been reactivated.` : `${p.name} has been deactivated.`);
      setTick((t) => t + 1);
    } catch {
      setMsg("Could not update that account. Check your permissions and connection.");
    }
    setBusyId(null);
  };

  const movePatient = async (p, newPhysioId) => {
    setBusyId(p.id);
    setMsg("");
    try {
      await updateDoc(doc(db, "users", p.id), {
        coachId: newPhysioId,
        statusChangedAt: serverTimestamp(),
        statusChangedBy: uid,
      });
      setPendingPhysio((x) => {
        const n = { ...x };
        delete n[p.id];
        return n;
      });
      setMsg(`${p.name} now belongs to ${nameOfPhysio(newPhysioId)}.`);
      setTick((t) => t + 1);
    } catch {
      setMsg("Could not move the patient. Check your permissions and connection.");
    }
    setBusyId(null);
  };

  const physioOptions = () =>
    activePhysios.map((p) => (
      <option key={p.id} value={p.id}>
        {p.name}
      </option>
    ));

  const patientRow = (p, dim) => (
    <div
      key={p.id}
      className="card mb-2"
      style={{ padding: "10px 16px", opacity: dim ? 0.85 : 1 }}
    >
      <div className="flex-between">
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 600 }}>{p.name}</div>
          <div className="muted small" style={{ overflowWrap: "anywhere" }}>
            {p.email}
          </div>
          {isAdmin && (
            <div className="muted small">
              Physio: {physioOk(p.coachId) || dim ? nameOfPhysio(p.coachId) : `${nameOfPhysio(p.coachId)} (inactive)`}
            </div>
          )}
        </div>
        {isAdmin && (
          <div className="flex gap-2" style={{ alignItems: "center", flexWrap: "wrap" }}>
            {dim ? (
              <button
                className="btn btn-ghost btn-sm"
                disabled={busyId === p.id}
                onClick={() => setActive(p, true)}
              >
                Reactivate
              </button>
            ) : (
              <>
                <select
                  aria-label={`Physio for ${p.name}`}
                  value={pendingPhysio[p.id] ?? p.coachId}
                  onChange={(e) =>
                    setPendingPhysio((x) => ({ ...x, [p.id]: e.target.value }))
                  }
                  style={{ width: "auto", minWidth: "140px" }}
                >
                  {!physioOk(p.coachId) && (
                    <option value={p.coachId}>{nameOfPhysio(p.coachId)} (inactive)</option>
                  )}
                  {physioOptions()}
                </select>
                {pendingPhysio[p.id] && pendingPhysio[p.id] !== p.coachId && (
                  <button
                    className="btn btn-primary btn-sm"
                    disabled={busyId === p.id}
                    onClick={() => movePatient(p, pendingPhysio[p.id])}
                  >
                    {busyId === p.id ? "Moving…" : "Save"}
                  </button>
                )}
                {confirmId === p.id ? (
                  <>
                    <button className="btn btn-ghost btn-sm" onClick={() => setConfirmId(null)}>
                      Keep
                    </button>
                    <button
                      className="btn btn-danger btn-sm"
                      disabled={busyId === p.id}
                      onClick={() => setActive(p, false)}
                    >
                      Confirm deactivate
                    </button>
                  </>
                ) : (
                  <button className="btn btn-danger btn-sm" onClick={() => setConfirmId(p.id)}>
                    Deactivate
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="page" style={{ position: "relative", zIndex: 1, maxWidth: "900px" }}>
      <h2 style={{ fontSize: "1.6rem", color: "#FF6B1A", marginBottom: 4 }}>PATIENTS</h2>
      <p className="muted small mb-3">
        {isAdmin
          ? "All patients in the organization, with their physio."
          : "Your patients. Only you and the admins can see them."}{" "}
        {NO_HEALTH_DATA_TEXT}
      </p>
      {loadErr && (
        <p className="small mb-3" style={{ color: "#ff7070" }}>
          {loadErr}
        </p>
      )}
      {msg && (
        <p className="small mb-3" style={{ color: "#c8bfb0" }}>
          {msg}
        </p>
      )}

      <div className="card mb-4">
        <div className="flex-between">
          <h3 style={{ fontSize: "1rem", color: "#FF6B1A" }}>Invite a patient</h3>
          <button className="btn btn-ghost btn-sm" onClick={() => setInviteOpen((o) => !o)}>
            {inviteOpen ? "Hide" : "+ New invite"}
          </button>
        </div>
        {inviteOpen && (
          <>
            <div className="grid-2">
              <div>
                <label htmlFor="pat-first">First name</label>
                <input
                  id="pat-first"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  autoComplete="off"
                />
              </div>
              <div>
                <label htmlFor="pat-last">Last name</label>
                <input
                  id="pat-last"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  autoComplete="off"
                />
              </div>
              <div>
                <label htmlFor="pat-email">Email</label>
                <input
                  id="pat-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  autoComplete="off"
                />
              </div>
              {isAdmin && (
                <div>
                  <label htmlFor="pat-physio">Responsible physio</label>
                  <select
                    id="pat-physio"
                    value={chosenPhysio}
                    onChange={(e) => setPhysioId(e.target.value)}
                  >
                    {activePhysios.length === 0 && <option value="">No physio yet</option>}
                    {physioOptions()}
                  </select>
                </div>
              )}
            </div>
            <div className="flex gap-3 mt-3" style={{ alignItems: "center", flexWrap: "wrap" }}>
              <button
                className="btn btn-primary"
                disabled={busy}
                onClick={createInvite}
                style={{ opacity: busy ? 0.6 : 1 }}
              >
                {busy ? "Creating…" : "Create invite"}
              </button>
              <span className="muted small">
                The invite only works for this email address, is valid for 7 days and can be used once.
              </span>
            </div>
            {created && (
              <div className="card card-orange mt-3" style={{ padding: "12px 16px" }}>
                <p className="small mb-2">
                  Invite created for <b>{created.name}</b>. Send them the link:
                </p>
                <div className="flex gap-2" style={{ flexWrap: "wrap" }}>
                  <a className="btn btn-primary btn-sm" href={mailtoFor(created, created.code)}>
                    ✉ Email the link
                  </a>
                  <button className="btn btn-ghost btn-sm" onClick={() => copy(linkFor(created.code))}>
                    Copy link
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {pending.length > 0 && (
        <>
          <SectionTitle>PENDING INVITES ({pending.length})</SectionTitle>
          <div className="mb-4">
            {pending.map((i) => (
              <div key={i.id} className="card mb-2" style={{ padding: "12px 16px" }}>
                <div className="flex-between">
                  <div>
                    <span style={{ fontWeight: 600, fontSize: "0.9rem" }}>
                      {i.inviteeName || "Unnamed invite"}
                    </span>
                    <div className="muted small mt-1">
                      {i.inviteeEmail ? `${i.inviteeEmail} · ` : ""}Expires {fmt(i.expiresAt)}
                      {isAdmin && i.coachId ? ` · physio: ${nameOfPhysio(i.coachId)}` : ""}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    {i.inviteeEmail && (
                      <a className="btn btn-ghost btn-xs" href={mailtoFor(i, i.id)}>
                        ✉ Email
                      </a>
                    )}
                    <button className="btn btn-ghost btn-xs" onClick={() => copy(linkFor(i.id))}>
                      Copy link
                    </button>
                    <button className="btn btn-danger btn-xs" onClick={() => revoke(i.id)}>
                      Revoke
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {isAdmin && orphaned.length > 0 && (
        <p className="small mb-3" style={{ color: "#ff9c9c" }}>
          {orphaned.length} patient{orphaned.length !== 1 ? "s" : ""} belong to an inactive physio. Choose a new physio in the list below.
        </p>
      )}

      <SectionTitle>PATIENTS ({active.length})</SectionTitle>
      {active.length === 0 ? (
        <p className="muted small mb-4">No patients yet. Create an invite above and share the link.</p>
      ) : (
        <div className="mb-4">{active.map((p) => patientRow(p, false))}</div>
      )}

      {inactive.length > 0 && (
        <>
          <div className="flex-between mb-3">
            <h4
              style={{
                fontFamily: "'Barlow Condensed',sans-serif",
                fontSize: "1rem",
                letterSpacing: "0.08em",
                color: "#8a7a6a",
              }}
            >
              INACTIVE ({inactive.length})
            </h4>
            <button className="btn btn-ghost btn-sm" onClick={() => setShowInactive((o) => !o)}>
              {showInactive ? "Hide" : "Show"}
            </button>
          </div>
          {showInactive && inactive.map((p) => patientRow(p, true))}
        </>
      )}
    </div>
  );
}
