import { useState } from "react";
import { addDoc, updateDoc, deleteDoc, setDoc, collection, doc, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase";
import { TYPES, cleanTemplate, moveItem, newId } from "../lib/consultation";
import { Icon } from "./Icon";

// Edit the questions of the form: wording, type, order, sections. Can be saved as a template shared in the organization.
export function TemplateEditor({ template, templates, answers, profile, authUser, defaultId, onChange, onDone, onUseTemplate }) {
  const [confirm, setConfirm] = useState(null);
  const [problems, setProblems] = useState([]);
  const [name, setName] = useState("");
  const [makeDefault, setMakeDefault] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const sections = template.sections;

  const setSections = (s) => onChange({ ...template, sections: s });
  const patchSection = (i, patch) => setSections(sections.map((s, k) => (k === i ? { ...s, ...patch } : s)));
  const patchQuestion = (i, j, patch) =>
    patchSection(i, { questions: sections[i].questions.map((q, k) => (k === j ? { ...q, ...patch } : q)) });
  const askDelete = (key, hasAnswer, doIt) => {
    if (hasAnswer && confirm !== key) return setConfirm(key);
    setConfirm(null);
    doIt();
  };

  const stored = templates.find((t) => t.id === template.id);
  const canUpdate = stored && (profile.role === "admin" || stored.createdBy === authUser.uid);

  const checked = () => {
    const r = cleanTemplate(template);
    setProblems(r.errors);
    return r;
  };
  const done = () => {
    const r = checked();
    if (r.ok) onDone();
  };
  const saveNew = async () => {
    const r = checked();
    const n = name.trim();
    if (!r.ok) return;
    if (!n) return setMsg("Give the template a name.");
    if (n.length > 60) return setMsg("The name is too long (max 60).");
    setBusy(true);
    setMsg("");
    try {
      const ref = await addDoc(collection(db, "consultationTemplates"), {
        orgId: profile.orgId,
        name: n,
        sections: r.value.sections,
        createdBy: authUser.uid,
        createdByName: profile.name || authUser.email || "",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        updatedBy: authUser.uid,
      });
      onUseTemplate({ id: ref.id, name: n, sections: r.value.sections });
      setName("");
      setMsg("Saved as a new template.");
      if (makeDefault) {
        await setDefault(ref.id);
        setMakeDefault(false);
      }
    } catch {
      setMsg("Could not save the template.");
    }
    setBusy(false);
  };
  // Which template new consultations start with ("" = built-in standard)
  const setDefault = async (id) => {
    try {
      await setDoc(doc(db, "consultationSettings", profile.orgId), {
        orgId: profile.orgId,
        defaultTemplateId: id,
        updatedAt: serverTimestamp(),
        updatedBy: authUser.uid,
      });
      setMsg(id ? "New consultations will now start with this template." : "New consultations start with the standard template again.");
    } catch {
      setMsg("Could not change the default template.");
    }
  };
  const update = async () => {
    const r = checked();
    if (!r.ok) return;
    setBusy(true);
    setMsg("");
    try {
      await updateDoc(doc(db, "consultationTemplates", stored.id), { sections: r.value.sections, updatedAt: serverTimestamp(), updatedBy: authUser.uid });
      setMsg(`Template "${stored.name}" updated for everyone.`);
    } catch {
      setMsg("Could not update the template.");
    }
    setBusy(false);
  };
  const removeTemplate = async () => {
    setBusy(true);
    try {
      await deleteDoc(doc(db, "consultationTemplates", stored.id));
      onUseTemplate(null);
    } catch {
      setMsg("Could not delete the template.");
    }
    setBusy(false);
    setConfirm(null);
  };

  const hasAns = (q) => !!String(answers[q.id] ?? "").trim() || !!answers[q.id + "_scale"];

  return (
    <div>
      <div className="cs-sec">
        <h3>Edit questions</h3>
        <p className="cs-note">
          Changes apply to this consultation. Save them as a template to reuse them with other clients; the standard template is never changed.
          Answers to removed questions are kept but not shown.
        </p>
        <button className="btn btn-primary" onClick={done}>Done</button>
      </div>

      {problems.length > 0 && (
        <div className="cs-err" role="alert">
          Fix this first:
          <ul>{problems.map((p) => <li key={p}>{p}</li>)}</ul>
        </div>
      )}

      {sections.map((s, i) => (
        <div className="cs-ed-sec" key={s.id}>
          <div className="cs-ed-row" style={{ marginTop: 0 }}>
            <div className="grow">
              <label htmlFor={"ts-" + s.id}>Section title</label>
              <input id={"ts-" + s.id} value={s.title} onChange={(e) => patchSection(i, { title: e.target.value })} />
            </div>
            <div className="cs-ed-ctrl" style={{ marginTop: 26 }}>
              <button type="button" className="cs-ic" aria-label="Move section up" disabled={i === 0} onClick={() => setSections(moveItem(sections, i, -1))}><Icon name="arrowUp" /></button>
              <button type="button" className="cs-ic" aria-label="Move section down" disabled={i === sections.length - 1} onClick={() => setSections(moveItem(sections, i, 1))}><Icon name="arrowDown" /></button>
              <button type="button" className="cs-ic" aria-label="Delete section"
                onClick={() => askDelete("s" + s.id, s.questions.some(hasAns), () => setSections(sections.filter((_, k) => k !== i)))}>
                {confirm === "s" + s.id ? "Sure?" : <Icon name="x" />}
              </button>
            </div>
          </div>
          <div style={{ marginTop: 10 }}>
            <label htmlFor={"tn-" + s.id}>Note under the title (optional)</label>
            <input id={"tn-" + s.id} style={{ width: "100%", boxSizing: "border-box" }} value={s.note || ""} onChange={(e) => patchSection(i, { note: e.target.value })} />
          </div>
          <label className="cs-toggle">
            <input type="checkbox" checked={!!s.athleteOnly} onChange={(e) => patchSection(i, { athleteOnly: e.target.checked })} />
            Only for athletes
          </label>

          {s.questions.map((q, j) => (
            <div className="cs-ed-q" key={q.id}>
              <div className="cs-ed-row" style={{ marginTop: 0 }}>
                <div className="grow">
                  <label htmlFor={"tq-" + q.id} className="sr-only">Question</label>
                  <input id={"tq-" + q.id} aria-label="Question" value={q.text} onChange={(e) => patchQuestion(i, j, { text: e.target.value })} />
                </div>
                <div className="cs-ed-ctrl">
                  <button type="button" className="cs-ic" aria-label="Move question up" disabled={j === 0}
                    onClick={() => patchSection(i, { questions: moveItem(s.questions, j, -1) })}><Icon name="arrowUp" /></button>
                  <button type="button" className="cs-ic" aria-label="Move question down" disabled={j === s.questions.length - 1}
                    onClick={() => patchSection(i, { questions: moveItem(s.questions, j, 1) })}><Icon name="arrowDown" /></button>
                  <button type="button" className="cs-ic" aria-label="Delete question"
                    onClick={() => askDelete("q" + q.id, hasAns(q), () => patchSection(i, { questions: s.questions.filter((_, k) => k !== j) }))}>
                    {confirm === "q" + q.id ? "Sure?" : <Icon name="x" />}
                  </button>
                </div>
              </div>
              <div className="cs-ed-row">
                <div style={{ width: 180 }}>
                  <label htmlFor={"ty-" + q.id} className="sr-only">Answer type</label>
                  <select id={"ty-" + q.id} aria-label="Answer type" value={q.type} onChange={(e) => patchQuestion(i, j, { type: e.target.value })}>
                    {Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
                {q.type === "yesno" && (
                  <div className="grow">
                    <input aria-label="Advice shown when the answer is Yes (optional)" placeholder="Advice shown on Yes (optional)" value={q.warning || ""} onChange={(e) => patchQuestion(i, j, { warning: e.target.value })} />
                  </div>
                )}
              </div>
            </div>
          ))}
          <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 12 }}
            onClick={() => patchSection(i, { questions: [...s.questions, { id: newId("q"), text: "", type: "text" }] })}>
            + Add question
          </button>
        </div>
      ))}

      <button type="button" className="btn btn-ghost" style={{ marginBottom: 16 }}
        onClick={() => setSections([...sections, { id: newId("s"), title: "", questions: [{ id: newId("q"), text: "", type: "text" }] }])}>
        + Add section
      </button>

      <div className="cs-sec">
        <h3>Save as template</h3>
        <p className="cs-note">Templates are shared with everyone in your organization. Only you and admins can change a template you made, or make it the default.</p>
        <div className="cs-ed-row" style={{ marginTop: 0 }}>
          <div className="grow">
            <label htmlFor="tpl-name">Name of the new template</label>
            <input id="tpl-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="For example: Athletes, short intake" />
          </div>
          <button type="button" className="btn btn-primary" style={{ marginTop: 26 }} onClick={saveNew} disabled={busy}>Save as new</button>
        </div>
        <label className="cs-toggle">
          <input type="checkbox" checked={makeDefault} onChange={(e) => setMakeDefault(e.target.checked)} />
          Use it as the default for new consultations
        </label>
        {canUpdate && (
          <div style={{ marginTop: 14, display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="btn btn-ghost" onClick={update} disabled={busy}>Update "{stored.name}"</button>
            {defaultId === stored.id ? (
              <button type="button" className="btn btn-ghost" onClick={() => setDefault("")}>Stop using as default</button>
            ) : (
              <button type="button" className="btn btn-ghost" onClick={() => setDefault(stored.id)}>Use as default for new consultations</button>
            )}
            {confirm === "deltpl" ? (
              <button type="button" className="btn btn-danger" onClick={removeTemplate} disabled={busy}>Confirm delete template</button>
            ) : (
              <button type="button" className="btn btn-ghost" onClick={() => setConfirm("deltpl")}>Delete "{stored.name}"</button>
            )}
          </div>
        )}
        {msg && <p className="small" style={{ marginTop: 10 }} role="status">{msg}</p>}
      </div>
    </div>
  );
}
