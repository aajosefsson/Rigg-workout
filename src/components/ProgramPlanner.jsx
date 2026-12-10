import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import "../planner.css";
import { DAYS } from "../lib/dates";
import { MAX_REST_NOTE, MAX_SESSIONS, MAX_WEEKS, emptyRestSession, emptySession, isRest, sessionLabel, validateProgram } from "../lib/programs";
import {
  canPlace,
  cellEmpty,
  cellFree,
  cloneSession,
  copySession,
  copyWeek,
  moveSession,
  neighbour,
  removeSession,
  repeatWeek,
  visibleWeeks,
} from "../lib/calendarOps";
import { BlocksEditor } from "./BlocksEditor";
import { HandoutDialog } from "./HandoutDialog";
import { PlannerCalendar } from "./PlannerCalendar";
import { useSessionTemplates } from "../hooks/useSessionTemplates";
import { Icon } from "./Icon";

// Plan a program as a calendar (weeks × weekdays). Click a session to edit it in the side panel,
// drag it to move it (hold Alt to copy). program = { id?, name, description, sessions };
// onSave(program) is async.
export function ProgramPlanner({ program, orgId, onSave, onClose }) {
  const [initial] = useState(() => ({
    name: program.name || "",
    description: program.description || "",
    sessions: program.sessions.length ? program.sessions : [emptySession(1, 0)],
  }));
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
  const [sessions, setSessions] = useState(initial.sessions);
  const [history, setHistory] = useState([]); // earlier versions of `sessions`, for Undo
  const [minWeeks, setMinWeeks] = useState(4);
  const [selectedId, setSelectedId] = useState(initial.sessions[0]?.id || null);
  const [handout, setHandout] = useState(false);
  const templates = useSessionTemplates(orgId);
  const [clip, setClip] = useState(null);
  const [toast, setToast] = useState(null);
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);

  const weeks = visibleWeeks(sessions, minWeeks);
  const selected = sessions.find((s) => s.id === selectedId) || null;
  const dirty =
    name !== initial.name ||
    description !== initial.description ||
    JSON.stringify(sessions) !== JSON.stringify(initial.sessions);

  // Every structural change goes through here so it can be undone
  const commit = (next, message) => {
    setHistory((h) => [...h.slice(-29), sessions]);
    setSessions(next);
    setToast(message ? { message, at: Date.now() } : null);
  };
  const undo = () => {
    if (!history.length) return;
    const prev = history[history.length - 1];
    setHistory(history.slice(0, -1));
    setSessions(prev);
    if (!prev.some((s) => s.id === selectedId)) setSelectedId(null);
    setToast({ message: "Undone", at: Date.now() });
  };

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undo();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  const full = () => setToast({ message: "That day already has 2 sessions.", at: Date.now() });
  const atLimit = sessions.length >= MAX_SESSIONS;
  const limit = () => setToast({ message: `A program can have at most ${MAX_SESSIONS} sessions.`, at: Date.now() });

  const onDrop = (id, week, weekday, copy) => {
    if (copy) {
      if (atLimit) return limit();
      const r = copySession(sessions, id, week, weekday);
      if (!r) return full();
      commit(r.sessions, "Session copied");
      setSelectedId(r.id);
    } else {
      const next = moveSession(sessions, id, week, weekday);
      if (!next) return full();
      if (next !== sessions) commit(next, "Session moved");
      setSelectedId(id);
    }
  };
  const onAdd = (week, weekday) => {
    if (atLimit) return limit();
    const s = emptySession(week, weekday);
    commit([...sessions, s], null);
    setSelectedId(s.id);
  };
  const onAddRest = (week, weekday) => {
    if (atLimit) return limit();
    if (!cellEmpty(sessions, week, weekday)) return full();
    const s = emptyRestSession(week, weekday);
    commit([...sessions, s], null);
    setSelectedId(s.id);
  };
  const onPaste = (week, weekday) => {
    if (!clip) return;
    if (atLimit) return limit();
    if (!canPlace(sessions, week, weekday, clip)) return full();
    const s = cloneSession(clip, week, weekday);
    commit([...sessions, s], "Session pasted");
    setSelectedId(s.id);
  };
  const onAddFromTemplate = (week, weekday, t) => {
    if (atLimit) return limit();
    if (!cellFree(sessions, week, weekday)) return full();
    const s = cloneSession({ ...emptySession(week, weekday), title: t.title || "", blocks: t.blocks || [] }, week, weekday);
    commit([...sessions, s], `Added “${t.name}” from a template`);
    setSelectedId(s.id);
  };
  // Keyboard: Ctrl+C and Delete on a session
  const onCopyId = (id) => {
    const s = sessions.find((x) => x.id === id);
    if (!s) return;
    setClip(s);
    setToast({ message: "Copied. Select an empty day and press Ctrl+V, or click Paste.", at: Date.now() });
  };
  const onDeleteId = (id) => {
    const nb = neighbour(sessions, id, 1) || neighbour(sessions, id, -1);
    commit(removeSession(sessions, id), "Session deleted");
    if (selectedId === id) setSelectedId(nb?.id || null);
  };
  const onCopyToNext = (week) => {
    const next = copyWeek(sessions, week, week + 1);
    if (!next) return limit();
    commit(next, `Week ${week} copied to week ${week + 1}`);
  };
  const onRepeat = (week) => {
    const next = repeatWeek(sessions, week, weeks);
    if (!next) return limit();
    commit(next, `Week ${week} repeated to week ${weeks}`);
  };

  const patchSelected = (patch) =>
    setSessions((list) => list.map((s) => (s.id === selectedId ? { ...s, ...patch } : s)));
  const moveSelected = (week, weekday) => {
    const next = moveSession(sessions, selectedId, week, weekday);
    if (!next) return full();
    if (next !== sessions) commit(next, null);
  };
  const deleteSelected = () => {
    const nb = neighbour(sessions, selectedId, 1) || neighbour(sessions, selectedId, -1);
    commit(removeSession(sessions, selectedId), "Session deleted");
    setSelectedId(nb?.id || null);
  };
  const copySelected = () => {
    setClip(selected);
    setToast({ message: "Copied. Click Paste on any empty day.", at: Date.now() });
  };

  const requestClose = () => {
    if (saving) return;
    if (dirty && !window.confirm("Discard your unsaved changes?")) return;
    onClose();
  };
  const save = async () => {
    const draft = { name, description, sessions };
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

  const prev = selected && neighbour(sessions, selected.id, -1);
  const next = selected && neighbour(sessions, selected.id, 1);

  // Rendered in <body> so the overlay covers the top bar (the page container sits below it)
  return createPortal(
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && requestClose()}>
      <div className="modal-inner modal-wide" style={{ position: "relative" }}>
        <div className="modal-header flex-between" style={{ gap: 12, flexWrap: "wrap" }}>
          <h3 style={{ color: "#FF6B1A" }}>{program.id ? "Edit program" : "New program"}</h3>
          <div className="flex gap-2" style={{ alignItems: "center" }}>
            <span className="muted small" aria-live="polite">{dirty ? "Unsaved changes" : "All changes saved"}</span>
            <button className="btn btn-ghost btn-sm" onClick={undo} disabled={!history.length} title="Undo (Ctrl+Z)">
              ↶ Undo
            </button>
            <button className="btn btn-ghost btn-sm" onClick={requestClose} disabled={saving}>Close</button>
            <button className="btn btn-primary btn-sm" onClick={save} disabled={saving || !dirty}>
              {saving ? "Saving…" : "Save program"}
            </button>
          </div>
        </div>
        <div className="modal-body">
          {err && <p className="small mb-3" style={{ color: "#ff7070" }} role="alert">{err}</p>}
          <div className="grid-2 mb-4">
            <div>
              <label htmlFor="pg-name">Program name</label>
              <input id="pg-name" value={name} maxLength={80} placeholder="e.g. 8 weeks strength base" onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <label htmlFor="pg-desc">Description (optional)</label>
              <input id="pg-desc" value={description} maxLength={500} onChange={(e) => setDescription(e.target.value)} />
            </div>
          </div>

          <div className="pc-layout">
            <div className="pc-main">
              <PlannerCalendar
                sessions={sessions}
                weeks={weeks}
                maxWeeks={MAX_WEEKS}
                selectedId={selectedId}
                hasClip={!!clip}
                onSelect={setSelectedId}
                onDrop={onDrop}
                onAdd={onAdd}
                onPaste={onPaste}
                onCopy={onCopyId}
                onDelete={onDeleteId}
                templates={templates}
                onAddFromTemplate={onAddFromTemplate}
                onAddRest={onAddRest}
                onCopyToNext={onCopyToNext}
                onRepeat={onRepeat}
                onAddWeek={() => setMinWeeks(weeks + 1)}
              />
              <p className="muted small mt-3">
                Click a day to edit it · drag a session to move it · hold Alt while dropping to copy · Ctrl+Z undoes.
              </p>
            </div>

            <aside className="pc-side card" aria-label="Selected session">
              {handout && selected && (
                <HandoutDialog session={selected} orgId={orgId} dateLabel={sessionLabel(selected)} onClose={() => setHandout(false)} />
              )}
              {!selected ? (
                <p className="muted small" style={{ padding: 20 }}>Select a session in the calendar to edit it here, or click + on an empty day to add one.</p>
              ) : (
                <>
                  <div className="pc-sidehead">
                    <div className="flex-between">
                      <div style={{ fontWeight: 700, color: "#FF6B1A" }}>{sessionLabel(selected)}</div>
                      <div className="flex gap-2">
                        <button className="btn btn-ghost btn-xs" onClick={() => setSelectedId(prev.id)} disabled={!prev} aria-label="Previous session"><Icon name="caretLeft" /></button>
                        <button className="btn btn-ghost btn-xs" onClick={() => setSelectedId(next.id)} disabled={!next} aria-label="Next session"><Icon name="caretRight" /></button>
                      </div>
                    </div>
                    <div className="flex gap-2 mt-2">
                      <button className="btn btn-ghost btn-sm" onClick={copySelected}>Copy</button>
                      {!isRest(selected) && <button className="btn btn-ghost btn-sm" onClick={() => setHandout(true)}>Hand-out</button>}
                      <button className="btn btn-danger btn-sm" onClick={deleteSelected}>{isRest(selected) ? "Delete rest day" : "Delete session"}</button>
                    </div>
                  </div>
                  <div className="pc-sidebody">
                  <div className="grid-2 mb-3">
                    <div>
                      <label htmlFor="sel-week">Week</label>
                      <select id="sel-week" value={selected.week} onChange={(e) => moveSelected(Number(e.target.value), selected.weekday)}>
                        {Array.from({ length: MAX_WEEKS }, (_, i) => i + 1).map((n) => (
                          <option key={n} value={n}>Week {n}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="sel-day">Day</label>
                      <select id="sel-day" value={selected.weekday} onChange={(e) => moveSelected(selected.week, Number(e.target.value))}>
                        {DAYS.map((d, i) => (
                          <option key={d} value={i}>{d}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  {isRest(selected) ? (
                    <div className="mb-3">
                      <label htmlFor="sel-rest-note">Rest day · message to the client</label>
                      <textarea
                        id="sel-rest-note"
                        rows={5}
                        maxLength={MAX_REST_NOTE}
                        value={selected.restNote || ""}
                        placeholder="e.g. Fill up on energy today, or go for a walk"
                        onChange={(e) => patchSelected({ restNote: e.target.value })}
                      />
                      <div className="muted small" style={{ marginTop: "6px" }}>
                        {(selected.restNote || "").length}/{MAX_REST_NOTE} · The client sees this on the rest day.
                      </div>
                    </div>
                  ) : (
                  <>
                  <div className="mb-3">
                    <label htmlFor="sel-title">Session title (optional)</label>
                    <input id="sel-title" value={selected.title} maxLength={120} placeholder="e.g. Lower body" onChange={(e) => patchSelected({ title: e.target.value })} />
                  </div>
                  <BlocksEditor key={selected.id} blocks={selected.blocks} onChange={(blocks) => patchSelected({ blocks })} />
                  </>
                  )}
                  </div>
                </>
              )}
            </aside>
          </div>
        </div>

        {toast && (
          <div className="pc-toast" role="status">
            <span>{toast.message}</span>
            {history.length > 0 && toast.message !== "Undone" && (
              <button className="btn btn-ghost btn-xs" onClick={undo}>Undo</button>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
