import { useEffect, useRef, useState } from "react";
import { doc, onSnapshot, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase";
import { TemplateEditor } from "./TemplateEditor";
import { useConsultationTemplates } from "../hooks/useConsultationTemplates";
import { useConsultationDefault } from "../hooks/useConsultationDefault";
import {
  DEFAULT_TEMPLATE, SPORTS, CONSENT, SCALE,
  cleanAnswers, progress, hasConsent,
} from "../lib/consultation";

// The consultation form. The coach fills it in during the first meeting; it saves by itself.
// subjectType: "client" (a user) or "prospect"; the document id is the client's uid or the prospect's id.
export function ConsultationForm({ subjectId, subjectType, orgId, coachId, authUser, profile }) {
  const { templates, loaded: tplLoaded } = useConsultationTemplates(orgId);
  const { defaultId, loaded: defLoaded } = useConsultationDefault(orgId);
  const [editing, setEditing] = useState(false);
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
          isNew: !snap.exists(),
          template: {
            id: d.templateId || DEFAULT_TEMPLATE.id,
            name: d.templateName || DEFAULT_TEMPLATE.name,
            sections: d.template?.sections || DEFAULT_TEMPLATE.sections,
          },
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
        template: { sections: s.template.sections },
        templateId: s.template.id,
        templateName: s.template.name,
        updatedAt: serverTimestamp(),
        updatedBy: authUser.uid,
      });
      dirty.current = false;
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  };

  // A consultation that was never saved starts with the organization's default template
  const orgDefault = state?.isNew && tplLoaded && defLoaded ? templates.find((t) => t.id === defaultId) : null;
  const startTemplate = orgDefault ? { id: orgDefault.id, name: orgDefault.name, sections: orgDefault.sections } : null;

  const change = (input) => {
    const next = state?.isNew ? { ...input, isNew: false, template: input.template === state.template && startTemplate ? startTemplate : input.template } : input;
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
  const template = startTemplate || state.template;
  const set = (id, v) => change({ ...state, answers: { ...answers, [id]: v } });
  const p = progress(answers, athlete, sports, template);
  const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
  const consent = hasConsent(answers);
  const applyTemplate = (t) => change({ ...state, template: t || { ...DEFAULT_TEMPLATE } });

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
  const renderYesNo = (q) => (
    <div className="cs-q">
      <span className="cs-label" id={"cs-l-" + q.id}>{q.text}</span>
      <div className="cs-yn" role="group" aria-labelledby={"cs-l-" + q.id}>
        {["yes", "no"].map((v) => (
          <button key={v} type="button" aria-pressed={answers[q.id] === v} onClick={() => set(q.id, answers[q.id] === v ? "" : v)}>
            {v === "yes" ? "Yes" : "No"}
          </button>
        ))}
      </div>
      {answers[q.id] === "yes" && (
        <>
          {q.warning && <div className="cs-warn" role="note"><b>Advice:</b> {q.warning}</div>}
          <textarea aria-label={q.text + " – note"} placeholder="Note" value={answers[q.id + "_note"] || ""} onChange={(e) => set(q.id + "_note", e.target.value)} />
        </>
      )}
    </div>
  );
  const renderQ = (q) => (
    <div key={q.id}>{q.type === "scale" ? renderScale(q) : q.type === "yesno" ? renderYesNo(q) : renderText(q)}</div>
  );

  const toggleSport = (k) =>
    change({ ...state, sports: sports.includes(k) ? sports.filter((x) => x !== k) : [...sports, k] });

  const statusText = { idle: "", dirty: "Unsaved changes…", saving: "Saving…", saved: "Saved", error: "Could not save. Retrying on next change." }[status];

  if (editing) {
    return (
      <TemplateEditor
        template={template}
        templates={templates}
        answers={answers}
        profile={profile}
        authUser={authUser}
        defaultId={defaultId}
        onChange={(t) => change({ ...state, template: t })}
        onUseTemplate={applyTemplate}
        onDone={() => setEditing(false)}
      />
    );
  }

  const hasAthleteSections = template.sections.some((s) => s.athleteOnly);
  const athleteCard = (
    <section className="cs-sec" key="athlete-toggle">
      <h3>Athlete</h3>
      <p className="cs-note">Only for clients who compete or train for a sport.</p>
      <label className="cs-toggle">
        <input type="checkbox" checked={athlete} onChange={(e) => change({ ...state, athlete: e.target.checked })} />
        This client is an athlete
      </label>
      {athlete && (
        <>
          <h3 style={{ fontSize: "1.1rem", marginTop: 18 }}>Sport cards</h3>
          <p className="cs-note">Tick the sports that apply to get more specific questions.</p>
          {SPORTS.map((sp) => (
            <div key={sp.key} className="cs-sport">
              <label className="cs-toggle">
                <input type="checkbox" checked={sports.includes(sp.key)} onChange={() => toggleSport(sp.key)} />
                {sp.title}
              </label>
              {sports.includes(sp.key) && (
                <>
                  <p className="cs-sport-hint">{sp.prompt}</p>
                  <textarea aria-label={sp.title} value={answers["sport_" + sp.key] || ""} onChange={(e) => set("sport_" + sp.key, e.target.value)} />
                </>
              )}
            </div>
          ))}
        </>
      )}
    </section>
  );

  // Numbered sections for everyone; athlete sections only when on
  let n = 0;
  let athleteShown = false;
  const body = [];
  template.sections.forEach((sec) => {
    if (sec.athleteOnly) {
      if (!athleteShown) {
        athleteShown = true;
        body.push(athleteCard);
      }
      if (!athlete) return;
    }
    const num = sec.athleteOnly ? "" : `${++n}. `;
    body.push(
      <section className="cs-sec" key={sec.id}>
        <h3>{num}{sec.title}</h3>
        {sec.note && <p className="cs-note">{sec.note}</p>}
        {sec.questions.map(renderQ)}
      </section>,
    );
  });
  if (!hasAthleteSections) body.push(athleteCard);

  return (
    <div>
      <div className="cs-bar">
        <div className="cs-meter">
          <div className="cs-meter-label">{p.done} of {p.total} answered {completed ? "· Completed" : ""}</div>
          <div className="cs-meter-track" role="progressbar" aria-label="Answered" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="cs-meter-fill" style={{ width: pct + "%" }} />
          </div>
        </div>
        <span className="cs-saved" aria-live="polite">{statusText}</span>
      </div>

      <div className="cs-tpl">
        <label htmlFor="cs-template">Template</label>
        <select
          id="cs-template"
          value={templates.some((t) => t.id === template.id) ? template.id : "default"}
          onChange={(e) => {
            const t = templates.find((x) => x.id === e.target.value);
            applyTemplate(t ? { id: t.id, name: t.name, sections: t.sections } : null);
          }}
        >
          <option value="default">{DEFAULT_TEMPLATE.name}</option>
          {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(true)}>Edit questions</button>
      </div>

      {body}

      <section className="cs-sec">
        <h3>Consent</h3>
        <label className="cs-toggle">
          <input type="checkbox" checked={consent} onChange={(e) => set("consent", e.target.checked ? "yes" : "")} />
          {CONSENT.text}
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
