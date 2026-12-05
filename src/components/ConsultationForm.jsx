import { useEffect, useRef, useState } from "react";
import { doc, onSnapshot, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase";
import {
  SECTIONS, ATHLETE, SPORTS, CLOSING, SCALE,
  cleanAnswers, progress, hasConsent, needsDoctor,
} from "../lib/consultation";

// The consultation form. The coach fills it in during the first meeting; it saves by itself.
// subjectType: "client" (a user) or "prospect"; the document id is the client's uid or the prospect's id.
export function ConsultationForm({ subjectId, subjectType, orgId, coachId, authUser }) {
  const [state, setState] = useState(null); // null until loaded
  const [status, setStatus] = useState("idle"); // idle | saving | saved | error
  const [err, setErr] = useState("");
  const dirty = useRef(false);
  const latest = useRef(null);
  const timer = useRef(null);

  const ref = doc(db, "consultations", subjectId);

  // Load once. Later snapshots (our own saves) are ignored so typing is never overwritten.
  useEffect(() => {
    let first = true;
    const unsub = onSnapshot(
      doc(db, "consultations", subjectId),
      (snap) => {
        if (!first) return;
        first = false;
        const d = snap.exists() ? snap.data() : {};
        setState({
          answers: d.answers || {},
          athlete: !!d.athlete,
          sports: Array.isArray(d.sports) ? d.sports : [],
          completed: !!d.completed,
        });
      },
      () => setErr("Could not load the consultation. Check the Firestore rules."),
    );
    return unsub;
  }, [subjectId]);

  const save = async (s) => {
    setStatus("saving");
    try {
      await setDoc(ref, {
        orgId, coachId, subjectType, subjectId,
        answers: cleanAnswers(s.answers),
        athlete: s.athlete,
        sports: s.sports,
        completed: s.completed,
        updatedAt: serverTimestamp(),
        updatedBy: authUser.uid,
      });
      dirty.current = false;
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  };

  const change = (next) => {
    setState(next);
    latest.current = next;
    dirty.current = true;
    setStatus("dirty");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => save(next), 900);
  };

  // Save what is pending if the coach leaves the page
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      if (dirty.current && latest.current) save(latest.current);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  if (err) return <div className="card" style={{ color: "#ff7070" }}>{err}</div>;
  if (!state) return <p className="muted small">Loading…</p>;

  const { answers, athlete, sports, completed } = state;
  const set = (id, v) => change({ ...state, answers: { ...answers, [id]: v } });
  const p = progress(answers, athlete, sports);
  const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
  const consent = hasConsent(answers);

  const renderText = (q) => (
    <div className="cs-q">
      <label htmlFor={"cs-" + q.id}>{q.text}</label>
      <textarea id={"cs-" + q.id} value={answers[q.id] || ""} onChange={(e) => set(q.id, e.target.value)} />
    </div>
  );
  const renderScale = (q) => (
    <div className="cs-q">
      <span className="cs-label" id={"cs-l-" + q.id}>{q.text}</span>
      <div className="cs-scale" role="group" aria-labelledby={"cs-l-" + q.id}>
        {SCALE.map((n) => (
          <button key={n} type="button" aria-pressed={answers[q.id + "_scale"] === n}
            onClick={() => set(q.id + "_scale", answers[q.id + "_scale"] === n ? 0 : n)}>{n}</button>
        ))}
      </div>
      <textarea aria-label={q.text + " – note"} placeholder="Note (optional)" value={answers[q.id] || ""} onChange={(e) => set(q.id, e.target.value)} />
    </div>
  );
  const renderQ = (q) => <div key={q.id}>{q.type === "scale" ? renderScale(q) : renderText(q)}</div>;

  const toggleSport = (k) =>
    change({ ...state, sports: sports.includes(k) ? sports.filter((x) => x !== k) : [...sports, k] });

  const statusText = { idle: "", dirty: "Unsaved changes…", saving: "Saving…", saved: "Saved", error: "Could not save. Retrying on next change." }[status];

  return (
    <div>
      <div className="cs-bar">
        <div className="cs-meter">
          <div className="cs-meter-label">{p.done} of {p.total} answered {completed ? "· Completed" : ""}</div>
          <div className="cs-meter-track" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="cs-meter-fill" style={{ width: pct + "%" }} />
          </div>
        </div>
        <span className="cs-saved" aria-live="polite">{statusText}</span>
      </div>

      {SECTIONS.map((sec) => (
        <section className="cs-sec" key={sec.key}>
          <h3>{sec.title}</h3>
          {sec.note && <p className="cs-note">{sec.note}</p>}
          {sec.screening && (
            <div className="cs-q">
              <span className="cs-label" id="cs-l-screening">{sec.screening.text}</span>
              <div className="cs-yn" role="group" aria-labelledby="cs-l-screening">
                {["yes", "no"].map((v) => (
                  <button key={v} type="button" aria-pressed={answers.screening === v} onClick={() => set("screening", answers.screening === v ? "" : v)}>
                    {v === "yes" ? "Yes" : "No"}
                  </button>
                ))}
              </div>
              {needsDoctor(answers) && (
                <>
                  <div className="cs-warn" role="note"><b>Advice:</b> {sec.screening.warning}</div>
                  <textarea aria-label="Screening note" placeholder="What did the client say?" value={answers.screening_note || ""} onChange={(e) => set("screening_note", e.target.value)} />
                </>
              )}
            </div>
          )}
          {sec.questions.map(renderQ)}
        </section>
      ))}

      <section className="cs-sec">
        <h3>Athlete add-on</h3>
        <p className="cs-note">Only for clients who compete or train for a sport.</p>
        <label className="cs-toggle">
          <input type="checkbox" checked={athlete} onChange={(e) => change({ ...state, athlete: e.target.checked })} />
          This client is an athlete
        </label>
        {athlete && (
          <>
            {ATHLETE.map((g) => (
              <div key={g.key}>
                <h3 style={{ fontSize: "1.1rem", marginTop: 16 }}>{g.title}</h3>
                {g.questions.map(renderQ)}
              </div>
            ))}
            <h3 style={{ fontSize: "1.1rem", marginTop: 18 }}>Sport cards</h3>
            <p className="cs-note">Tick the sports that apply to get more specific questions.</p>
            {SPORTS.map((s) => (
              <div key={s.key} className="cs-sport">
                <label className="cs-toggle">
                  <input type="checkbox" checked={sports.includes(s.key)} onChange={() => toggleSport(s.key)} />
                  {s.title}
                </label>
                {sports.includes(s.key) && (
                  <>
                    <p className="cs-sport-hint">{s.prompt}</p>
                    <textarea aria-label={s.title} value={answers["sport_" + s.key] || ""} onChange={(e) => set("sport_" + s.key, e.target.value)} />
                  </>
                )}
              </div>
            ))}
          </>
        )}
      </section>

      <section className="cs-sec">
        <h3>{CLOSING.title}</h3>
        {CLOSING.questions.map(renderQ)}
        <label className="cs-toggle" style={{ marginTop: 16 }}>
          <input type="checkbox" checked={consent} onChange={(e) => set("consent", e.target.checked ? "yes" : "")} />
          {CLOSING.consent.text}
        </label>
        <div style={{ marginTop: 14 }}>
          <button type="button" className={completed ? "btn btn-ghost" : "btn btn-primary"} disabled={!completed && !consent}
            onClick={() => change({ ...state, completed: !completed })}>
            {completed ? "Reopen consultation" : "Mark as completed"}
          </button>
          {!completed && !consent && <span className="cs-note" style={{ marginLeft: 10 }}>Tick the consent first.</span>}
        </div>
      </section>
    </div>
  );
}
