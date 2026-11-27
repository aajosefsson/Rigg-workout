import { useState } from "react";
import { DAYS } from "../lib/dates";
import {
  MAX_SESSIONS,
  MAX_WEEKS,
  emptySession,
  newId,
  sessionLabel,
  sortedSessions,
  validateProgram,
} from "../lib/programs";
import { BlocksEditor } from "./BlocksEditor";

// Create or edit a program. program = { name, description, sessions }; onSave(program) is async.
export function ProgramEditor({ program, onSave, onClose }) {
  const [draft, setDraft] = useState(() => ({
    name: program.name || "",
    description: program.description || "",
    sessions: program.sessions.length ? program.sessions : [emptySession(1, 0)],
  }));
  const [openId, setOpenId] = useState(() => draft.sessions[0]?.id);
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);

  const setSession = (id, patch) =>
    setDraft((d) => ({
      ...d,
      sessions: d.sessions.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  const addSession = () => {
    if (draft.sessions.length >= MAX_SESSIONS) return;
    const last = sortedSessions(draft.sessions).pop();
    const s = emptySession(last?.week || 1, Math.min(6, (last?.weekday ?? -1) + 1));
    setDraft((d) => ({ ...d, sessions: [...d.sessions, s] }));
    setOpenId(s.id);
  };
  const duplicate = (s) => {
    if (draft.sessions.length >= MAX_SESSIONS) return;
    const copy = {
      ...s,
      id: newId(),
      blocks: s.blocks.map((b) => ({
        ...b,
        variables: [...(b.variables || [])],
        exercises: [...(b.exercises || [])],
      })),
    };
    setDraft((d) => ({ ...d, sessions: [...d.sessions, copy] }));
    setOpenId(copy.id);
  };
  const remove = (id) =>
    setDraft((d) => ({ ...d, sessions: d.sessions.filter((s) => s.id !== id) }));

  const save = async () => {
    const problem = validateProgram(draft);
    if (problem) return setErr(problem);
    setSaving(true);
    setErr("");
    try {
      await onSave(draft);
    } catch {
      setErr("Could not save the program. Check your connection and permissions.");
      setSaving(false);
    }
  };

  const ordered = sortedSessions(draft.sessions);
  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && !saving && onClose()}>
      <div className="modal-inner">
        <div className="modal-header flex-between">
          <h3 style={{ color: "#FF6B1A" }}>{program.id ? "Edit program" : "New program"}</h3>
          <button className="btn btn-ghost btn-sm" onClick={onClose} disabled={saving}>
            Close
          </button>
        </div>
        <div className="modal-body">
          {err && <p className="small mb-3" style={{ color: "#ff7070" }} role="alert">{err}</p>}
          <div className="mb-3">
            <label htmlFor="pg-name">Program name</label>
            <input id="pg-name" value={draft.name} maxLength={80} placeholder="e.g. 8 weeks strength base" onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} />
          </div>
          <div className="mb-4">
            <label htmlFor="pg-desc">Description (optional)</label>
            <textarea id="pg-desc" rows={2} maxLength={500} value={draft.description} onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))} />
          </div>

          <div className="muted small mb-2" style={{ fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>
            Sessions ({draft.sessions.length})
          </div>
          {ordered.map((s) => {
            const open = openId === s.id;
            return (
              <div key={s.id} className="card mb-2" style={{ padding: "10px 14px" }}>
                <div className="flex-between">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    aria-expanded={open}
                    onClick={() => setOpenId(open ? null : s.id)}
                    style={{ textAlign: "left", flex: 1 }}
                  >
                    <strong>{sessionLabel(s)}</strong>
                    {s.title ? ` · ${s.title}` : ""}
                    <span className="muted small"> · {s.blocks.length} block{s.blocks.length !== 1 ? "s" : ""}</span>
                  </button>
                  <button type="button" className="btn btn-ghost btn-xs" onClick={() => duplicate(s)}>Duplicate</button>
                  <button type="button" className="btn btn-danger btn-xs" aria-label={`Remove ${sessionLabel(s)}`} onClick={() => remove(s.id)}>✕</button>
                </div>
                {open && (
                  <div className="mt-3">
                    <div className="grid-2 mb-3">
                      <div>
                        <label htmlFor={`w-${s.id}`}>Week</label>
                        <select id={`w-${s.id}`} value={s.week} onChange={(e) => setSession(s.id, { week: Number(e.target.value) })}>
                          {Array.from({ length: MAX_WEEKS }, (_, i) => i + 1).map((n) => (
                            <option key={n} value={n}>Week {n}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor={`d-${s.id}`}>Day</label>
                        <select id={`d-${s.id}`} value={s.weekday} onChange={(e) => setSession(s.id, { weekday: Number(e.target.value) })}>
                          {DAYS.map((d, i) => (
                            <option key={d} value={i}>{d}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="mb-3">
                      <label htmlFor={`t-${s.id}`}>Session title (optional)</label>
                      <input id={`t-${s.id}`} value={s.title} maxLength={120} placeholder="e.g. Lower body" onChange={(e) => setSession(s.id, { title: e.target.value })} />
                    </div>
                    <BlocksEditor blocks={s.blocks} onChange={(blocks) => setSession(s.id, { blocks })} />
                  </div>
                )}
              </div>
            );
          })}
          <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={addSession} disabled={draft.sessions.length >= MAX_SESSIONS}>
            + Add session
          </button>

          <div className="flex gap-2 mt-4" style={{ justifyContent: "flex-end" }}>
            <button className="btn btn-ghost" onClick={onClose} disabled={saving}>Cancel</button>
            <button className="btn btn-primary" onClick={save} disabled={saving}>
              {saving ? "Saving…" : "Save program"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
