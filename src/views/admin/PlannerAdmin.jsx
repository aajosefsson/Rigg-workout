import { useState, useEffect, useRef } from "react";
import {
  BLOCK_COLORS,
  BLOCK_TEMPLATES,
  nextSessionNumber,
  EMPTY_WOD,
  templatePatch,
} from "../../lib/constants";
import {
  MONTHS,
  todayStr,
  formatDate,
  getMondayOfWeek,
  addDays,
  getWeekDates,
} from "../../lib/dates";
import { cleanBlock } from "../../lib/resultFields";
import { ResultFieldsEditor } from "../../components/ResultFieldsEditor";
import { TemplateBar } from "../../components/TemplateBar";
import { PlannerCalendar } from "../../components/PlannerCalendar";
import { useSessionTemplates } from "../../hooks/useSessionTemplates";
import { HandoutDialog } from "../../components/HandoutDialog";
import { dateAt, planCopies, toCalSessions } from "../../lib/clientCalendar";
import { Icon } from "../../components/Icon";

const CAL_WEEKS = 4;
// ids are numbers made from the clock; bulk copies need a fresh one each
let lastWodId = 0;
const newWodId = () => (lastWodId = Math.max(Date.now(), lastWodId + 1));

// ─── PLANNER ADMIN ─────────────────────────────────────────────────────────────
export function PlannerAdmin({
  period,
  updateWorkout,
  addWorkout,
  deleteWorkout,
  memberRoster,
  getSessionMembers,
  setSessionMembersForWod,
  profile,
  authUser,
}) {
  const today = todayStr();
  const periodMonday = getMondayOfWeek(period.startDate || today);
  const totalWeeks = period.durationWeeks || 8;
  const maxStart = Math.max(0, totalWeeks - CAL_WEEKS); // first week of the last 4-week window
  const [weekOffset, setWeekOffset] = useState(() => {
    const todayM = getMondayOfWeek(today);
    const diff = Math.round(
      (new Date(todayM + "T12:00:00") - new Date(periodMonday + "T12:00:00")) /
        (7 * 24 * 3600 * 1000),
    );
    return Math.max(0, Math.min(maxStart, diff));
  });
  const [selDate, setSelDate] = useState(null);
  const [editWod, setEditWod] = useState(null);
  const [handout, setHandout] = useState(false);
  const [modalTab, setModalTab] = useState("wod"); // "wod" | "participants"
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copyDate, setCopyDate] = useState("");
  const [copyMsg, setCopyMsg] = useState("");
  const [draftMems, setDraftMems] = useState([]); // participants of a session that isn't saved yet
  const templates = useSessionTemplates(profile?.orgId);
  const [clip, setClip] = useState(null);
  const [toast, setToast] = useState(null);
  const [editSnap, setEditSnap] = useState("");
  const panelRef = useRef(null);

  const weeksShown = Math.min(CAL_WEEKS, totalWeeks - weekOffset);
  const wodsForDate = (date) =>
    period.workouts
      .filter((w) => w.date === date)
      .sort(
        (a, b) =>
          (a.sessionNumber || 0) - (b.sessionNumber || 0) || a.id - b.id,
      );

  const isDirty =
    !!editWod && JSON.stringify({ editWod, draftMems }) !== editSnap;
  const discardOk = () =>
    !isDirty || window.confirm("Discard your unsaved changes to this session?");
  const closeEditor = () => {
    if (!discardOk()) return;
    setSelDate(null);
    setEditWod(null);
  };

  // wodId given -> edit that session; otherwise add a new one (max 2 per day)
  const openDay = (date, wodId) => {
    const list = wodsForDate(date);
    if (!wodId && list.length >= 2) return false;
    if (editWod && wodId && wodId === editWod.id) return true;
    if (!discardOk()) return false;
    setSelDate(date);
    setModalTab("wod");
    setConfirmDelete(false);
    const ex = wodId ? list.find((w) => w.id === wodId) : null;
    const next = ex
      ? { ...ex, blocks: ex.blocks.map((b) => ({ ...b })) }
      : {
          ...EMPTY_WOD(),
          date,
          sessionNumber: nextSessionNumber(period.workouts),
        };
    setEditWod(next);
    setDraftMems([]);
    setEditSnap(JSON.stringify({ editWod: next, draftMems: [] }));
    setCopyDate("");
    setCopyMsg("");
    return true;
  };
  const saveWod = () => {
    const exists = period.workouts.some((w) => w.id === editWod.id);
    const cleaned = { ...editWod, blocks: editWod.blocks.map(cleanBlock) };
    if (exists) updateWorkout(period.id, cleaned);
    else {
      addWorkout(period.id, cleaned);
      if (draftMems.length) setSessionMembersForWod(cleaned.id, draftMems);
    }
    setSelDate(null);
    setEditWod(null);
  };
  // Copy this session (without results or participants) to another day, as a new session
  const copyWod = () => {
    setCopyMsg("");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(copyDate || "")) {
      setCopyMsg("Pick a date to copy to.");
      return;
    }
    if (editWod.blocks.some((b) => !String(b.description || "").trim())) {
      setCopyMsg("Every block needs a description before it can be copied.");
      return;
    }
    if (wodsForDate(copyDate).length >= 2) {
      setCopyMsg("That day already has 2 sessions.");
      return;
    }
    const blocks = editWod.blocks.map((b) => ({
      ...cleanBlock(b),
      variables: [...(b.variables || [])],
    }));
    addWorkout(period.id, {
      ...editWod,
      blocks,
      id: Date.now(),
      date: copyDate,
      sessionNumber: nextSessionNumber(period.workouts),
    });
    setCopyMsg(`Copied to ${formatDate(copyDate)}.`);
  };

  const deleteDay = () => {
    const ex = period.workouts.find((w) => w.id === editWod.id);
    if (ex && !confirmDelete) {
      setConfirmDelete(true);
      return;
    } // saved sessions need a second click to confirm
    if (ex) deleteWorkout(period.id, ex.id); // also removes its participant list
    setSelDate(null);
    setEditWod(null);
  };

  // Participants for the open modal. A saved session updates its list right away; an unsaved
  // one keeps the list here and only stores it on Save, so Cancel leaves nothing behind.
  const currentWodId = editWod?.id;
  const isSavedWod =
    !!editWod && period.workouts.some((w) => w.id === currentWodId);
  const sessionMems = !editWod
    ? []
    : isSavedWod
      ? getSessionMembers(currentWodId)
      : draftMems;
  const setMems = (mems) =>
    isSavedWod
      ? setSessionMembersForWod(currentWodId, mems)
      : setDraftMems(mems);
  const toggleParticipant = (name) => {
    if (!editWod) return;
    if (sessionMems.includes(name))
      setMems(sessionMems.filter((n) => n !== name));
    else if (sessionMems.length < 16) setMems([...sessionMems, name]);
  };

  // ── Calendar: drag to move, Alt-drag to copy, copy/repeat a week ──
  const editingOpen = !!editWod;
  useEffect(() => {
    if (editingOpen && window.innerWidth < 900)
      panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [editingOpen]);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 8000);
    return () => clearTimeout(t);
  }, [toast]);
  const notify = (message, undo) => setToast({ message, undo });
  const undoable = (fn) => () => {
    setToast(null);
    fn();
    notify("Undone");
  };

  const windowStart = addDays(periodMonday, weekOffset * 7);
  const calSessions = toCalSessions(
    period.workouts.map((w) => ({ ...w, title: `#${w.sessionNumber} ${w.title || "WoD"}` })),
    windowStart,
    weeksShown,
  ).map((s) => {
    const n = getSessionMembers(s.id).length;
    return { ...s, extra: n ? `👥 ${n}/16` : "" };
  });
  const todayOffset = Math.round(
    (new Date(today + "T12:00:00") - new Date(windowStart + "T12:00:00")) / 86400000,
  );
  const todayCal =
    todayOffset >= 0 && todayOffset < weeksShown * 7
      ? `${Math.floor(todayOffset / 7) + 1}-${todayOffset % 7}`
      : null;
  const findWod = (id) => period.workouts.find((w) => String(w.id) === String(id));
  const dayFull = (date, exceptId) =>
    wodsForDate(date).filter((w) => w.id !== exceptId).length >= 2;
  // a copy without results or participants (those belong to the original session)
  const cloneWod = (src, date, id, sessionNumber) => ({
    ...src,
    id,
    date,
    sessionNumber,
    blocks: src.blocks.map((b) => ({
      ...cleanBlock(b),
      variables: [...(b.variables || [])],
    })),
  });

  const onCalSelect = (id) => {
    const w = findWod(id);
    if (w) openDay(w.date, w.id);
  };
  const onCalAdd = (week, weekday) => openDay(dateAt(windowStart, week, weekday));
  const onCalDrop = (id, week, weekday, copy) => {
    const w = findWod(id);
    const date = dateAt(windowStart, week, weekday);
    if (!w || (!copy && w.date === date)) return;
    if (dayFull(date, copy ? null : w.id)) return notify("That day already has 2 sessions.");
    if (copy) {
      const nid = newWodId();
      addWorkout(period.id, cloneWod(w, date, nid, nextSessionNumber(period.workouts)));
      notify("Session copied", undoable(() => deleteWorkout(period.id, nid)));
    } else {
      const from = w.date;
      updateWorkout(period.id, { ...w, date });
      if (editWod && editWod.id === w.id) {
        const moved = { ...editWod, date };
        setEditWod(moved);
        setSelDate(date);
        if (!isDirty) setEditSnap(JSON.stringify({ editWod: moved, draftMems }));
      }
      notify("Session moved", undoable(() => updateWorkout(period.id, { ...w, date: from })));
    }
  };
  const pasteSource = (src, week, weekday, message) => {
    const date = dateAt(windowStart, week, weekday);
    if (dayFull(date)) return notify("That day already has 2 sessions.");
    const nid = newWodId();
    addWorkout(period.id, cloneWod(src, date, nid, nextSessionNumber(period.workouts)));
    notify(message, undoable(() => deleteWorkout(period.id, nid)));
  };
  const onCalPaste = (week, weekday) => {
    if (clip) pasteSource(clip, week, weekday, "Session pasted");
  };
  const onCalAddFromTemplate = (week, weekday, t) =>
    pasteSource({ title: t.title || "", blocks: t.blocks || [] }, week, weekday, `Added “${t.name}” from a template`);
  // Keyboard: Ctrl+C on a session
  const onCalCopy = (id) => {
    const w = findWod(id);
    if (!w) return;
    setClip({ ...w });
    notify("Copied. Select an empty day and press Ctrl+V, or click Paste.");
  };
  // Keyboard: Delete opens the session and asks for the usual confirmation
  const onCalDelete = (id) => {
    const w = findWod(id);
    if (w && openDay(w.date, w.id)) {
      setConfirmDelete(true);
      notify("Click “Confirm delete” in the panel to remove this session.");
    }
  };
  // Copies a week onto the following week(s), only into free slots (nothing is overwritten)
  const copyWeekTo = (week, lastWeek) => {
    const start = dateAt(windowStart, week, 0);
    const end = addDays(start, 6);
    const sources = period.workouts.filter((w) => w.date >= start && w.date <= end);
    const offsets = [];
    for (let n = 1; week + n <= lastWeek; n++) offsets.push(n);
    const { creates, skipped } = planCopies(period.workouts, sources, offsets);
    if (!creates.length)
      return notify(skipped ? "Nothing copied: those days are already full." : "Nothing to copy.");
    const list = [...period.workouts];
    const ids = [];
    creates.forEach((c) => {
      const wod = cloneWod(c.source, c.date, newWodId(), nextSessionNumber(list));
      list.push(wod);
      ids.push(wod.id);
      addWorkout(period.id, wod);
    });
    notify(
      `${ids.length} session${ids.length !== 1 ? "s" : ""} copied${skipped ? `, ${skipped} skipped (day full)` : ""}`,
      undoable(() => ids.forEach((id) => deleteWorkout(period.id, id))),
    );
  };

  const allWeeks = Array.from({ length: totalWeeks }, (_, i) =>
    getWeekDates(addDays(periodMonday, i * 7)),
  );

  return (
    <div>
      <div className="flex-between mb-4">
        <h3 style={{ fontSize: "1.2rem" }}>
          Weeks {weekOffset + 1}–{weekOffset + weeksShown} of {totalWeeks}
        </h3>
        <div className="flex gap-2">
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => setWeekOffset((w) => Math.max(0, w - CAL_WEEKS))}
            disabled={weekOffset <= 0}
          >
            <Icon name="caretLeft" /> Earlier
          </button>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => {
              const d = getMondayOfWeek(today);
              const diff = Math.round(
                (new Date(d + "T12:00:00") -
                  new Date(periodMonday + "T12:00:00")) /
                  (7 * 24 * 3600 * 1000),
              );
              setWeekOffset(Math.max(0, Math.min(maxStart, diff)));
            }}
          >
            This Week
          </button>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() =>
              setWeekOffset((w) => Math.min(maxStart, w + CAL_WEEKS))
            }
            disabled={weekOffset >= maxStart}
          >
            Later <Icon name="caretRight" />
          </button>
        </div>
      </div>

      <div className="pc-layout" style={{ marginBottom: "24px" }}>
        <div className="pc-main" style={{ position: "relative" }}>
          <PlannerCalendar
            sessions={calSessions}
            weeks={weeksShown}
            maxWeeks={weeksShown}
            weekLabel={(w) => `Week ${weekOffset + w}`}
            dayLabel={(w, wd) => {
              const d = new Date(dateAt(windowStart, w, wd) + "T12:00:00");
              return d.getDate() === 1 || (w === 1 && wd === 0)
                ? `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`
                : String(d.getDate());
            }}
            todayKey={todayCal}
            copyHint="Copy this week's sessions to the next week (only into free days)"
            hasClip={!!clip}
            selectedId={editWod?.id ?? null}
            onSelect={onCalSelect}
            onDrop={onCalDrop}
            onAdd={onCalAdd}
            onPaste={onCalPaste}
            onCopy={onCalCopy}
            onDelete={onCalDelete}
            templates={templates}
            onAddFromTemplate={onCalAddFromTemplate}
            onCopyToNext={(w) => copyWeekTo(w, w + 1)}
            onRepeat={(w) => copyWeekTo(w, weeksShown)}
          />
          <p className="muted small mt-2">
            Click a session to edit it · drag to move it · hold Alt while dropping to copy.
            {clip ? ` Copied: ${clip.title || "session"}. Click Paste on a day.` : ""}
          </p>
          {toast && (
            <div className="pc-toast" role="status" style={{ position: "fixed", bottom: "24px" }}>
              <span>{toast.message}</span>
              {toast.undo && (
                <button className="btn btn-ghost btn-xs" onClick={toast.undo}>Undo</button>
              )}
            </div>
          )}
        </div>
        {handout && editWod && (
          <HandoutDialog session={editWod} orgId={profile?.orgId} dateLabel={selDate ? formatDate(selDate) : ""} onClose={() => setHandout(false)} />
        )}
        {selDate && editWod && (
                <aside className="pc-side pc-side-page card" ref={panelRef} aria-label="Session editor">
                    {/* Modal header — a true fixed header, not part of the scrolling body, so Save/Cancel/Delete are always reachable with no gap */}
                    <div
                      className="pc-sidehead flex-between"
                      style={{ flexWrap: "wrap", gap: "10px" }}
                    >
                      <h3 style={{ color: "#FF6B1A" }}>{formatDate(selDate)}</h3>
                      <div className="flex gap-2">
                        <button className="btn btn-ghost btn-sm" onClick={() => setHandout(true)}>
                          Hand-out
                        </button>
                        <button className="btn btn-danger btn-sm" onClick={deleteDay}>
                          {confirmDelete ? "Confirm delete" : "Delete"}
                        </button>
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={closeEditor}
                        >
                          {isDirty ? "Cancel" : "Close"}
                        </button>
                        <button className="btn btn-primary btn-sm" onClick={saveWod}>
                          Save
                        </button>
                      </div>
                    </div>
        
                    <div className="pc-sidebody">
                      {/* Modal tabs */}
                      <div
                        style={{
                          display: "flex",
                          borderBottom: "1px solid rgba(255,255,255,0.07)",
                          marginBottom: "18px",
                        }}
                      >
                        {[
                          ["wod", "WoD"],
                          ["participants", `Participants (${sessionMems.length}/16)`],
                        ].map(([k, l]) => (
                          <button
                            key={k}
                            style={{
                              padding: "7px 16px",
                              border: "none",
                              background: "transparent",
                              cursor: "pointer",
                              color: modalTab === k ? "#FF6B1A" : "#8a7a6a",
                              fontFamily: "'Barlow',sans-serif",
                              fontSize: "0.85rem",
                              fontWeight: 600,
                              borderBottom:
                                modalTab === k
                                  ? "2px solid #FF6B1A"
                                  : "2px solid transparent",
                              marginBottom: "-1px",
                              transition: "all 0.15s",
                            }}
                            onClick={() => setModalTab(k)}
                          >
                            {l}
                          </button>
                        ))}
                      </div>
        
                      {/* WoD tab */}
                      {modalTab === "wod" && (
                        <>
                          {profile && authUser && (
                            <TemplateBar
                              profile={profile}
                              authUser={authUser}
                              allowApply={!isSavedWod}
                              getCurrent={() => ({
                                title: editWod.title,
                                blocks: editWod.blocks,
                              })}
                              onApply={(t) =>
                                setEditWod((p) => ({
                                  ...p,
                                  title: p.title || t.title,
                                  blocks: t.blocks,
                                }))
                              }
                            />
                          )}
                          {isSavedWod && (
                            <div className="card mb-3" style={{ padding: "12px 14px" }}>
                              <div
                                className="muted small"
                                style={{
                                  marginBottom: "8px",
                                  fontWeight: 700,
                                  textTransform: "uppercase",
                                  letterSpacing: "0.06em",
                                }}
                              >
                                Copy this session
                              </div>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm mb-2"
                                onClick={() => {
                                  setClip({ ...editWod });
                                  setSelDate(null);
                                  setEditWod(null);
                                  notify("Copied. Click Paste on any day in the calendar.");
                                }}
                              >
                                Copy to paste in the calendar
                              </button>
                              <div
                                className="flex gap-2"
                                style={{ flexWrap: "wrap", alignItems: "center" }}
                              >
                                <input
                                  type="date"
                                  aria-label="Copy to date"
                                  value={copyDate}
                                  onChange={(e) => setCopyDate(e.target.value)}
                                  style={{ width: "auto" }}
                                />
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  onClick={copyWod}
                                >
                                  Copy to this day
                                </button>
                              </div>
                              {copyMsg && (
                                <p className="small mt-2" style={{ color: "#c8bfb0" }}>
                                  {copyMsg}
                                </p>
                              )}
                            </div>
                          )}
                          <div className="grid-2 mb-3">
                            <div>
                              <label>WoD Title</label>
                              <input
                                value={editWod.title}
                                onChange={(e) =>
                                  setEditWod((p) => ({ ...p, title: e.target.value }))
                                }
                                placeholder="Session name"
                              />
                            </div>
                            <div>
                              <label>Session #</label>
                              <input
                                type="number"
                                value={editWod.sessionNumber}
                                onChange={(e) =>
                                  setEditWod((p) => ({
                                    ...p,
                                    sessionNumber: Number(e.target.value),
                                  }))
                                }
                              />
                            </div>
                          </div>
                          {editWod.blocks.map((block, idx) => (
                            <div key={idx} className="card card-orange mb-3">
                              <div className="flex-between mb-2">
                                <span
                                  style={{
                                    fontWeight: 700,
                                    color: BLOCK_COLORS[block.name] || "#FF6B1A",
                                  }}
                                >
                                  Block {block.name}
                                </span>
                                <button
                                  className="btn btn-danger btn-xs"
                                  onClick={() =>
                                    setEditWod((p) => ({
                                      ...p,
                                      blocks: p.blocks.filter((_, i) => i !== idx),
                                    }))
                                  }
                                >
                                  <Icon name="x" />
                                </button>
                              </div>
                              <div
                                className="flex gap-2 mb-2"
                                style={{ flexWrap: "wrap" }}
                              >
                                <span
                                  className="muted small"
                                  style={{ alignSelf: "center" }}
                                >
                                  Templates:
                                </span>
                                {Object.keys(BLOCK_TEMPLATES).map((name) => (
                                  <button
                                    key={name}
                                    type="button"
                                    className="btn btn-ghost btn-xs"
                                    onClick={() =>
                                      setEditWod((p) => ({
                                        ...p,
                                        blocks: p.blocks.map((b, i) =>
                                          i === idx
                                            ? { ...b, ...templatePatch(name) }
                                            : b,
                                        ),
                                      }))
                                    }
                                  >
                                    {name}
                                  </button>
                                ))}
                              </div>
                              <textarea
                                value={block.description}
                                onChange={(e) =>
                                  setEditWod((p) => ({
                                    ...p,
                                    blocks: p.blocks.map((b, i) =>
                                      i === idx
                                        ? { ...b, description: e.target.value }
                                        : b,
                                    ),
                                  }))
                                }
                                placeholder="Block description…"
                                style={{ marginBottom: "8px" }}
                              />
                              <ResultFieldsEditor
                                block={block}
                                onChange={(patch) =>
                                  setEditWod((p) => ({
                                    ...p,
                                    blocks: p.blocks.map((b, i) =>
                                      i === idx ? { ...b, ...patch } : b,
                                    ),
                                  }))
                                }
                              />
                            </div>
                          ))}
                          {editWod.blocks.length < 4 && (
                            <button
                              className="btn btn-ghost btn-sm"
                              onClick={() => {
                                const n = ["A", "B", "C", "D"],
                                  u = editWod.blocks.map((b) => b.name),
                                  next = n.find((x) => !u.includes(x));
                                if (next)
                                  setEditWod((p) => ({
                                    ...p,
                                    blocks: [
                                      ...p.blocks,
                                      {
                                        name: next,
                                        description: "",
                                        variables: ["Rounds"],
                                      },
                                    ],
                                  }));
                              }}
                            >
                              + Add Block
                            </button>
                          )}
                        </>
                      )}
        
                      {/* Participants tab */}
                      {modalTab === "participants" && (
                        <div>
                          <div className="flex-between mb-3">
                            <p style={{ fontSize: "0.85rem", color: "#c8bfb0" }}>
                              Select up to 16 participants for this session.
                            </p>
                            {sessionMems.length > 0 && (
                              <button
                                className="btn btn-ghost btn-xs"
                                onClick={() => setMems([])}
                              >
                                Clear all
                              </button>
                            )}
                          </div>
        
                          {memberRoster.length === 0 ? (
                            <p className="muted small">
                              No members in roster yet. Add members in the Members tab
                              first.
                            </p>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              {memberRoster.map((name) => {
                                const isIn = sessionMems.includes(name);
                                const isFull = !isIn && sessionMems.length >= 16;
                                return (
                                  <button
                                    key={name}
                                    className={`member-pill ${isIn ? "active" : ""}`}
                                    onClick={() => toggleParticipant(name)}
                                    disabled={isFull}
                                    style={
                                      isFull
                                        ? { opacity: 0.35, cursor: "not-allowed" }
                                        : {}
                                    }
                                  >
                                    {isIn ? <><Icon name="check" /> </> : null}
                                    {name}
                                  </button>
                                );
                              })}
                            </div>
                          )}
        
                          {sessionMems.length > 0 && (
                            <div
                              style={{
                                marginTop: "16px",
                                paddingTop: "14px",
                                borderTop: "1px solid rgba(255,255,255,0.07)",
                              }}
                            >
                              <p
                                style={{
                                  fontSize: "0.75rem",
                                  color: "#8a7a6a",
                                  fontWeight: 700,
                                  textTransform: "uppercase",
                                  letterSpacing: "0.06em",
                                  marginBottom: "8px",
                                }}
                              >
                                Registered ({sessionMems.length})
                              </p>
                              <div className="flex flex-wrap gap-2">
                                {sessionMems.map((name) => (
                                  <span
                                    key={name}
                                    style={{
                                      padding: "4px 10px",
                                      borderRadius: "20px",
                                      background: "rgba(255,107,26,0.12)",
                                      border: "1px solid rgba(255,107,26,0.25)",
                                      color: "#FF9A4D",
                                      fontSize: "0.8rem",
                                      fontWeight: 600,
                                    }}
                                  >
                                    {name}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                </aside>
              )}
      </div>

      {/* 8-week overview */}
      <div className="section-header">
        <h4
          style={{
            fontSize: "0.85rem",
            color: "#8a7a6a",
            fontFamily: "'Barlow Condensed',sans-serif",
            letterSpacing: "0.08em",
          }}
        >
          {totalWeeks}-WEEK OVERVIEW
        </h4>
        <div className="section-line" />
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "6px",
          marginBottom: "32px",
        }}
      >
        {allWeeks.map((week, wi) => {
          const sessionCount = week.reduce(
            (n, d) => n + wodsForDate(d).length,
            0,
          );
          const s = new Date(week[0] + "T12:00:00"),
            e = new Date(week[6] + "T12:00:00");
          return (
            <div
              key={wi}
              className={`card ${wi >= weekOffset && wi < weekOffset + weeksShown ? "card-orange" : ""}`}
              style={{ padding: "10px 16px", cursor: "pointer" }}
              onClick={() => setWeekOffset(Math.min(wi, maxStart))}
            >
              <div className="flex-between">
                <span style={{ fontSize: "0.82rem", fontWeight: 600 }}>
                  Week {wi + 1}: {s.getDate()}{" "}
                  {MONTHS[s.getMonth()].slice(0, 3)} – {e.getDate()}{" "}
                  {MONTHS[e.getMonth()].slice(0, 3)}
                </span>
                <div className="flex gap-2">
                  <div
                    style={{
                      display: "flex",
                      gap: "3px",
                      alignItems: "center",
                    }}
                  >
                    {week.map((d) => {
                      const w = wodsForDate(d).length > 0;
                      return (
                        <span
                          key={d}
                          style={{
                            width: "8px",
                            height: "8px",
                            borderRadius: "2px",
                            background: w ? "#FF6B1A" : "rgba(255,255,255,0.1)",
                            display: "inline-block",
                          }}
                        />
                      );
                    })}
                  </div>
                  <span className="muted small">
                    {sessionCount} session{sessionCount !== 1 ? "s" : ""}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

    </div>
  );
}
