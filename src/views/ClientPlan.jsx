import { useState, useEffect, useRef } from "react";
import {
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  onSnapshot,
  collection,
  query,
  where,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../firebase";
import { ReplyBox } from "../components/ReplyBox";
import { commentsOf, replyOf, withReply } from "../lib/replies";
import { BLOCK_COLORS, BLOCK_TEMPLATES, templatePatch } from "../lib/constants";
import {
  MONTHS,
  todayStr,
  formatDate,
  getMondayOfWeek,
  addDays,
} from "../lib/dates";
import {
  blockSets,
  restField,
  togetherField,
  exercisesOf,
  isDetailed,
  perSetVarsOf,
} from "../lib/resultFields";
import { ResultFieldsEditor } from "../components/ResultFieldsEditor";
import { ProgressPanel } from "../components/ProgressPanel";
import { ResultSummary } from "../components/ResultSummary";
import { useSessionTemplates } from "../hooks/useSessionTemplates";
import { CoachLogResults } from "../components/CoachLogResults";
import { SessionLogger } from "../components/SessionLogger";
import { ClientPrograms } from "../components/ClientPrograms";
import { CheckInsPanel } from "../components/CheckInsPanel";
import { HandoutDialog } from "../components/HandoutDialog";
import { ClientOverview } from "../components/ClientOverview";
import { hasResults } from "../lib/dashboard";
import { makePrevLookup } from "../lib/resultView";
import { TemplateBar } from "../components/TemplateBar";
import { entriesFromWorkouts } from "../lib/progress";
import { PlannerCalendar } from "../components/PlannerCalendar";
import { dateAt, planCopies, toCalSessions } from "../lib/clientCalendar";
import { MAX_REST_NOTE, cleanRestNote, isRest } from "../lib/programs";
import { Icon } from "../components/Icon";

const CAL_WEEKS = 4;

// ─── CLIENT PLAN (a coach's private schedule for one client) ───────────────────
export function ClientPlan({
  client,
  profile,
  authUser,
  coachName,
  allClients = [],
  section = "plan",
  onSection = () => {},
  onPlanCheckIns = () => {},
  focus = null, // {workoutId, block}: open this session (and scroll to this block) once it has loaded
}) {
  const today = todayStr();
  const orgId = profile.orgId;
  const [workouts, setWorkouts] = useState([]);
  const [loadErr, setLoadErr] = useState("");
  const [weekStart, setWeekStart] = useState(getMondayOfWeek(today));
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formErr, setFormErr] = useState("");
  const [confirmDel, setConfirmDel] = useState(false);
  const [savedNote, setSavedNote] = useState("");
  const [copyClient, setCopyClient] = useState("");
  const [copyDate, setCopyDate] = useState("");
  const [copyBusy, setCopyBusy] = useState(false);
  const [copyMsg, setCopyMsg] = useState("");
  const [clip, setClip] = useState(null);
  const [editSnap, setEditSnap] = useState("");
  const [handout, setHandout] = useState(false);
  const templates = useSessionTemplates(orgId);
  const [logging, setLogging] = useState(null); // id of the session the coach is logging for the client
  const panelRef = useRef(null);
  const focusDone = useRef(false);
  const [flashBlock, setFlashBlock] = useState(null);
  const [toast, setToast] = useState(null);
  const copyOptions = allClients.some((c) => c.id === client.id)
    ? allClients
    : [client, ...allClients];

  // Live: the coach sees a client's results the moment they are logged, and setup changes show up at once
  useEffect(() => {
    const base = [
      where("orgId", "==", orgId),
      where("clientId", "==", client.id),
    ];
    const q =
      profile.role === "coach"
        ? query(
            collection(db, "clientWorkouts"),
            ...base,
            where("coachId", "==", authUser.uid),
          )
        : query(collection(db, "clientWorkouts"), ...base);
    const unsub = onSnapshot(
      q,
      (snap) => {
        setWorkouts(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoadErr("");
      },
      () =>
        setLoadErr(
          "Could not load this client's sessions. Check your connection and the Firestore rules.",
        ),
    );
    return unsub;
  }, [client.id, orgId, profile.role, authUser.uid]);

  const byDate = {};
  workouts.forEach((w) => {
    (byDate[w.date] = byDate[w.date] || []).push(w);
  });
  Object.values(byDate).forEach((list) =>
    list.sort(
      (a, b) =>
        (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0),
    ),
  );
  // The coach's reply to the client's comment on a block (an empty text removes it)
  const saveReply = async (wid, blockName, text) => {
    const w = workouts.find((x) => x.id === wid);
    if (!w) throw new Error("The session is gone");
    await updateDoc(doc(db, "clientWorkouts", wid), {
      replies: withReply(w.replies, blockName, text, profile?.name || authUser?.email, new Date().toISOString()),
      updatedAt: serverTimestamp(),
    });
  };
  const prevLookup = editing
    ? makePrevLookup(workouts, editing.id, editing.date)
    : null;
  const windowEnd = addDays(weekStart, CAL_WEEKS * 7 - 1);
  const wkStartD = new Date(weekStart + "T12:00:00"),
    wkEndD = new Date(windowEnd + "T12:00:00");
  const weekLabel = `${wkStartD.getDate()} ${MONTHS[wkStartD.getMonth()].slice(0, 3)} – ${wkEndD.getDate()} ${MONTHS[wkEndD.getMonth()].slice(0, 3)}`;
  // keep the calendar where it is unless the date is outside it
  const ensureVisible = (date) => {
    if (date < weekStart || date > windowEnd) setWeekStart(getMondayOfWeek(date));
  };
  const upcoming = workouts
    .filter((w) => w.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 10);
  const loggedRows = workouts
    .filter((w) => hasResults(w))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 8);
  const recent = workouts
    .filter((w) => w.date < today)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 8);

  // wid given -> edit that session; otherwise add a new one (max 2 per day)
  const isDirty = !!editing && JSON.stringify(editing) !== editSnap;
  const discardOk = () =>
    !isDirty || window.confirm("Discard your unsaved changes to this session?");
  // The coach logged a block's results for the client: show them in the editor without counting as an unsaved change
  const savedResults = (blockName, vals) => {
    setEditing((e) => (e ? { ...e, results: { ...(e.results || {}), [blockName]: vals } } : e));
    setEditSnap((snap) => {
      try {
        const o = JSON.parse(snap);
        o.results = { ...(o.results || {}), [blockName]: vals };
        return JSON.stringify(o);
      } catch {
        return snap;
      }
    });
  };
  const closeEditor = () => {
    if (discardOk()) setEditing(null);
  };

  const openDay = (date, wid) => {
    const list = byDate[date] || [];
    if (!wid && (list.length >= 2 || list.some(isRest))) return false;
    if (editing && wid && wid === editing.id) return true;
    if (!discardOk()) return false;
    const ex = wid ? list.find((w) => w.id === wid) : null;
    setFormErr("");
    setConfirmDel(false);
    ensureVisible(date);
    const next =
      ex && isRest(ex)
        ? { id: ex.id, date: ex.date, title: "Rest day", blocks: [], rest: true, restNote: ex.restNote || "", results: null }
        : ex
        ? {
            id: ex.id,
            date: ex.date,
            title: ex.title || "",
            blocks: (ex.blocks || []).map((b) => ({
              ...b,
              variables: [...(b.variables || [])],
            })),
            results: ex.results || null,
          }
        : {
            date,
            title: "",
            blocks: [
              {
                name: "A",
                description: "",
                variables: ["Rounds", "Weight (kg)"],
              },
            ],
            results: null,
          };
    setEditing(next);
    setEditSnap(JSON.stringify(next));
    return true;
  };

  // a rest day: a whole day off with a note for the client (needs an empty day)
  const openRest = (date) => {
    if ((byDate[date] || []).length) return false;
    if (!discardOk()) return false;
    setFormErr("");
    setConfirmDel(false);
    ensureVisible(date);
    const next = { date, title: "Rest day", blocks: [], rest: true, restNote: "", results: null };
    setEditing(next);
    setEditSnap(JSON.stringify(next));
    return true;
  };

  // Coming from the dashboard: open the session with the comment, then jump to that block
  useEffect(() => {
    if (!focus || !focus.workoutId || focusDone.current) return;
    const w = workouts.find((x) => x.id === focus.workoutId);
    if (!w) return;
    focusDone.current = true;
    openDay(w.date, w.id);
    if (focus.block) setFlashBlock(focus.block);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, workouts]);
  const hasEditing = !!editing;
  const editingId = editing ? editing.id : null;
  useEffect(() => {
    if (!flashBlock || !hasEditing) return undefined;
    // Scroll to the comment's reply box (or the block when there is none). Twice, because the panel is still
    // settling (the page scrolls to the panel first, and results can take a moment to appear).
    const go = () => {
      const el =
        document.querySelector(`[data-block-reply="${flashBlock}"]`) ||
        document.querySelector(`[data-block-card="${flashBlock}"]`);
      el?.scrollIntoView({ block: "center" });
    };
    const t1 = setTimeout(go, 300);
    const t2 = setTimeout(go, 900);
    const off = setTimeout(() => setFlashBlock(null), 4500);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(off);
    };
  }, [flashBlock, hasEditing, editingId]);

  const editingOpen = !!editing;
  useEffect(() => {
    if (editingOpen && window.innerWidth < 900)
      panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [editingOpen]);

  // ── Calendar: drag to move, Alt-drag to copy, copy/repeat a week ──
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 8000);
    return () => clearTimeout(t);
  }, [toast]);
  const notify = (message, undo) => setToast({ message, undo });
  const calSessions = toCalSessions(workouts, weekStart, CAL_WEEKS);
  const todayOffset = Math.round(
    (new Date(today + "T12:00:00") - new Date(weekStart + "T12:00:00")) / 86400000,
  );
  const todayCal =
    todayOffset >= 0 && todayOffset < CAL_WEEKS * 7
      ? `${Math.floor(todayOffset / 7) + 1}-${todayOffset % 7}`
      : null;

  // a copy of a session on another date: no results, not part of any program assignment
  const createCopy = async (src, date) => {
    const ref = doc(collection(db, "clientWorkouts"));
    await setDoc(ref, {
      date,
      title: isRest(src) ? "Rest day" : src.title || "",
      blocks: (src.blocks || []).map((b) => ({
        ...b,
        variables: [...(b.variables || [])],
        exercises: [...(b.exercises || [])],
      })),
      ...(isRest(src) ? { rest: true, restNote: cleanRestNote(src.restNote) } : {}),
      orgId,
      clientId: client.id,
      coachId: client.coachId,
      createdBy: authUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  };
  // can this session not go on that day? (a rest day needs an empty day, a session needs a day that is neither full nor a rest day)
  const dayFull = (date, exceptId, src) => {
    const others = (byDate[date] || []).filter((w) => w.id !== exceptId);
    return isRest(src) ? others.length > 0 : others.length >= 2 || others.some(isRest);
  };
  const fullMsg = (src) => (isRest(src) ? "A rest day needs an empty day." : "That day already has 2 sessions or a rest day.");
  const runUndo = (fn) => async () => {
    setToast(null);
    try {
      await fn();
      notify("Undone");
    } catch {
      notify("Could not undo. Check your connection.");
    }
  };

  const onCalSelect = (id) => {
    const w = workouts.find((x) => x.id === id);
    if (w) openDay(w.date, w.id);
  };
  const onCalAdd = (week, weekday) => openDay(dateAt(weekStart, week, weekday));
  const onCalAddRest = (week, weekday) => openRest(dateAt(weekStart, week, weekday));
  const onCalDrop = async (id, week, weekday, copy) => {
    const w = workouts.find((x) => x.id === id);
    const date = dateAt(weekStart, week, weekday);
    if (!w || (!copy && w.date === date)) return;
    if (dayFull(date, copy ? null : id, w)) return notify(fullMsg(w));
    try {
      if (copy) {
        const newId = await createCopy(w, date);
        notify("Session copied", runUndo(() => deleteDoc(doc(db, "clientWorkouts", newId))));
      } else {
        const from = w.date;
        await updateDoc(doc(db, "clientWorkouts", id), { date, updatedAt: serverTimestamp() });
        notify(
          w.results ? "Session moved (its logged results moved with it)" : "Session moved",
          runUndo(() => updateDoc(doc(db, "clientWorkouts", id), { date: from, updatedAt: serverTimestamp() })),
        );
      }
    } catch {
      notify("Could not save the change. Check your connection and permissions.");
    }
  };
  const pasteSource = async (src, week, weekday, message) => {
    const date = dateAt(weekStart, week, weekday);
    if (dayFull(date, null, src)) return notify(fullMsg(src));
    try {
      const newId = await createCopy(src, date);
      notify(message, runUndo(() => deleteDoc(doc(db, "clientWorkouts", newId))));
    } catch {
      notify("Could not add the session.");
    }
  };
  const onCalPaste = (week, weekday) => {
    if (clip) pasteSource(clip, week, weekday, "Session pasted");
  };
  const onCalAddFromTemplate = (week, weekday, t) =>
    pasteSource({ title: t.title || "", blocks: t.blocks || [] }, week, weekday, `Added “${t.name}” from a template`);
  // Keyboard: Ctrl+C on a session
  const onCalCopy = (id) => {
    const w = workouts.find((x) => x.id === id);
    if (!w) return;
    setClip(isRest(w) ? { title: "Rest day", blocks: [], rest: true, restNote: w.restNote || "" } : { title: w.title, blocks: w.blocks });
    notify("Copied. Select an empty day and press Ctrl+V, or click Paste.");
  };
  // Keyboard: Delete opens the session and asks for the usual confirmation (sessions may hold the client's results)
  const onCalDelete = (id) => {
    const w = workouts.find((x) => x.id === id);
    if (w && openDay(w.date, w.id)) {
      setConfirmDel(true);
      notify("Click “Confirm delete” in the panel to remove this session.");
    }
  };
  // Copies a week onto the following week(s), only into free slots (nothing is overwritten)
  const copyWeekTo = async (week, lastWeek) => {
    const start = dateAt(weekStart, week, 0);
    const end = addDays(start, 6);
    const sources = workouts.filter((w) => w.date >= start && w.date <= end);
    const offsets = [];
    for (let n = 1; week + n <= lastWeek; n++) offsets.push(n);
    const { creates, skipped } = planCopies(workouts, sources, offsets);
    if (!creates.length)
      return notify(skipped ? "Nothing copied: those days are already full." : "Nothing to copy.");
    const ids = [];
    let failed = 0;
    for (let i = 0; i < creates.length; i += 5) {
      const res = await Promise.allSettled(creates.slice(i, i + 5).map((c) => createCopy(c.source, c.date)));
      res.forEach((r) => (r.status === "fulfilled" ? ids.push(r.value) : failed++));
    }
    const note = [
      `${ids.length} session${ids.length !== 1 ? "s" : ""} copied`,
      skipped ? `${skipped} skipped (day full)` : "",
      failed ? `${failed} failed` : "",
    ].filter(Boolean).join(", ");
    notify(
      note,
      ids.length
        ? runUndo(async () => {
            for (let i = 0; i < ids.length; i += 5)
              await Promise.all(ids.slice(i, i + 5).map((id) => deleteDoc(doc(db, "clientWorkouts", id))));
          })
        : undefined,
    );
  };

  const setBlock = (i, patch) =>
    setEditing((p) => ({
      ...p,
      blocks: p.blocks.map((b, j) => (j === i ? { ...b, ...patch } : b)),
    }));
  const addBlock = () =>
    setEditing((p) => {
      const next = ["A", "B", "C", "D"].find(
        (n) => !p.blocks.some((b) => b.name === n),
      );
      return next
        ? {
            ...p,
            blocks: [
              ...p.blocks,
              { name: next, description: "", variables: ["Rounds"] },
            ],
          }
        : p;
    });
  const removeBlock = (i) =>
    setEditing((p) => ({ ...p, blocks: p.blocks.filter((_, j) => j !== i) }));

  const save = async () => {
    setFormErr("");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(editing.date || "")) {
      setFormErr("Pick a date.");
      return;
    }
    const restDay = !!editing.rest;
    if (!restDay && !editing.blocks.length) {
      setFormErr("Add at least one block.");
      return;
    }
    if (!restDay && editing.blocks.some((b) => !b.description.trim())) {
      setFormErr("Every block needs a description.");
      return;
    }
    const others = workouts.filter((w) => w.date === editing.date && w.id !== editing.id);
    if (restDay && others.length) {
      setFormErr("A rest day needs an empty day. Pick another date, or remove what is on that day first.");
      return;
    }
    if (!restDay && others.some(isRest)) {
      setFormErr("That day is a rest day. Pick another date, or remove the rest day first.");
      return;
    }
    if (others.length >= 2) {
      setFormErr(
        "A day can have at most 2 sessions. Pick another date or open one of the existing sessions.",
      );
      return;
    }
    setSaving(true);
    const blocks = restDay
      ? []
      : editing.blocks.map((b) => ({
          name: b.name,
          description: b.description.trim(),
          variables: b.variables || [],
          sets: blockSets(b),
          ...restField(b),
          ...togetherField(b),
          exercises: exercisesOf(b),
        }));
    const base = {
      date: editing.date,
      title: restDay ? "Rest day" : (editing.title || "").trim(),
      blocks,
      ...(restDay ? { rest: true, restNote: cleanRestNote(editing.restNote) } : {}),
    };
    try {
      if (editing.id) {
        await updateDoc(doc(db, "clientWorkouts", editing.id), {
          ...base,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(collection(db, "clientWorkouts")), {
          ...base,
          orgId,
          clientId: client.id,
          coachId: client.coachId,
          createdBy: authUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      ensureVisible(base.date);
      setEditing(null);
      setSavedNote("Session saved. The client sees it straight away.");
      setTimeout(() => setSavedNote(""), 5000);
    } catch {
      setFormErr(
        "Could not save. Check your permissions and connection, then try again.",
      );
    }
    setSaving(false);
  };

  // Copies what is in the editor (without results) to another day and/or another client
  const copySession = async () => {
    setCopyMsg("");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(copyDate || "")) {
      setCopyMsg("Pick a date to copy to.");
      return;
    }
    if (editing.blocks.some((b) => !b.description.trim())) {
      setCopyMsg("Every block needs a description before it can be copied.");
      return;
    }
    const target =
      copyOptions.find((c) => c.id === (copyClient || client.id)) || client;
    setCopyBusy(true);
    try {
      const baseQ = [
        where("orgId", "==", orgId),
        where("clientId", "==", target.id),
        where("date", "==", copyDate),
      ];
      const q =
        profile.role === "coach"
          ? query(
              collection(db, "clientWorkouts"),
              ...baseQ,
              where("coachId", "==", authUser.uid),
            )
          : query(collection(db, "clientWorkouts"), ...baseQ);
      const existing = await getDocs(q);
      if (existing.size >= 2) {
        setCopyMsg(`${target.name} already has 2 sessions on that day.`);
        setCopyBusy(false);
        return;
      }
      const blocks = editing.blocks.map((b) => ({
        name: b.name,
        description: b.description.trim(),
        variables: b.variables || [],
        sets: blockSets(b),
        ...restField(b),
        ...togetherField(b),
        exercises: exercisesOf(b),
      }));
      await setDoc(doc(collection(db, "clientWorkouts")), {
        date: copyDate,
        title: (editing.title || "").trim(),
        blocks,
        orgId,
        clientId: target.id,
        coachId: target.coachId,
        createdBy: authUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCopyMsg(
        `Copied to ${target.id === client.id ? "this client" : target.name} on ${formatDate(copyDate)}.`,
      );
    } catch {
      setCopyMsg("Could not copy the session. Check your permissions and try again.");
    }
    setCopyBusy(false);
  };

  const del = async () => {
    if (!confirmDel) {
      setConfirmDel(true);
      return;
    }
    try {
      await deleteDoc(doc(db, "clientWorkouts", editing.id));
      setEditing(null);
    } catch {
      setFormErr("Could not delete the session.");
    }
  };

  // what each block asks the client to log, e.g. "B: 3 exercises × 5 sets"
  const setupSummary = (w) =>
    (w.blocks || [])
      .filter((b) => isDetailed(b) && perSetVarsOf(b).length)
      .map((b) => {
        const n = exercisesOf(b).length,
          st = blockSets(b);
        return `${b.name}: ${[n ? `${n} exercise${n !== 1 ? "s" : ""}` : "", st > 1 ? `${st} sets` : ""].filter(Boolean).join(" × ")}`;
      })
      .join(" · ");

  const loggingW = logging ? workouts.find((w) => w.id === logging) : null;

  const sessionRow = (w, jump = false) => (
    <div
      key={w.id}
      className="card mb-2"
      style={{ padding: "10px 16px", cursor: "pointer" }}
      onClick={() => {
        openDay(w.date, w.id);
        if (jump) onSection("plan");
      }}
    >
      <div className="flex-between">
        <div>
          <span className="session-tag" style={{ fontSize: "0.72rem" }}>
            {formatDate(w.date)}
          </span>
          <span
            style={{ marginLeft: "8px", fontWeight: 600, fontSize: "0.9rem" }}
          >
            {isRest(w) ? <><Icon name="moon" /> Rest day</> : w.title || "Session"}
          </span>
          {isRest(w) && w.restNote && (
            <div className="muted small" style={{ marginTop: "4px" }}>{w.restNote}</div>
          )}
          {setupSummary(w) && (
            <div className="muted small" style={{ marginTop: "4px" }}>
              Logging: {setupSummary(w)}
            </div>
          )}
        </div>
        {isRest(w) ? null : (
        <span className="muted small" style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <span>
            {(w.blocks || []).length} block
            {(w.blocks || []).length !== 1 ? "s" : ""}
            {w.results ? " · results logged" : ""}
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={(e) => {
              e.stopPropagation();
              setLogging(w.id);
              onSection("plan");
            }}
          >
            Log session
          </button>
        </span>
        )}
      </div>
    </div>
  );

  return (
    <div style={{ position: "relative", zIndex: 1 }}>
      {handout && editing && (
        <HandoutDialog
          session={editing}
          orgId={orgId}
          dateLabel={editing.date ? formatDate(editing.date) : ""}
          onClose={() => setHandout(false)}
        />
      )}

      {loadErr && (
        <div
          className="card mb-4"
          style={{ color: "#ff7070", fontSize: "0.85rem" }}
        >
          {loadErr}
        </div>
      )}
      {savedNote && (
        <p className="small mb-3" style={{ color: "#7dde7d" }}>
          {savedNote}
        </p>
      )}

      {section === "overview" && (
        <ClientOverview client={client} workouts={workouts} today={today} orgId={orgId} onSection={onSection} />
      )}

      {section === "plan" && loggingW && (
        <SessionLogger
          key={loggingW.id}
          workout={loggingW}
          clientName={client.name}
          dateLabel={formatDate(loggingW.date)}
          onClose={() => setLogging(null)}
        />
      )}

      {section === "plan" && !loggingW && (
        <>
      <div className="flex-between mb-3">
        <h3 style={{ fontSize: "1.15rem" }}>{weekLabel}</h3>
        <div className="flex gap-2">
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => setWeekStart(addDays(weekStart, -7 * CAL_WEEKS))}
          >
            <Icon name="caretLeft" /> Earlier
          </button>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => setWeekStart(getMondayOfWeek(today))}
          >
            This week
          </button>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => setWeekStart(addDays(weekStart, 7 * CAL_WEEKS))}
          >
            Later <Icon name="caretRight" />
          </button>
        </div>
      </div>

      <div className="pc-layout" style={{ marginBottom: "12px" }}>
        <div className="pc-main" style={{ position: "relative" }}>
        <PlannerCalendar
          sessions={calSessions}
          weeks={CAL_WEEKS}
          maxWeeks={CAL_WEEKS}
          weekLabel={(w) => {
            const d = new Date(dateAt(weekStart, w, 0) + "T12:00:00");
            return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
          }}
          dayLabel={(w, wd) => {
            const d = new Date(dateAt(weekStart, w, wd) + "T12:00:00");
            return d.getDate() === 1 || (w === 1 && wd === 0)
              ? `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`
              : String(d.getDate());
          }}
          todayKey={todayCal}
          copyHint="Copy this week's sessions to the next week (only into free days)"
          hasClip={!!clip}
          selectedId={editing?.id || null}
          onSelect={onCalSelect}
          onDrop={onCalDrop}
          onAdd={onCalAdd}
          onPaste={onCalPaste}
          onCopy={onCalCopy}
          onDelete={onCalDelete}
          templates={templates}
          onAddFromTemplate={onCalAddFromTemplate}
          onAddRest={onCalAddRest}
          onCopyToNext={(w) => copyWeekTo(w, w + 1)}
          onRepeat={(w) => copyWeekTo(w, CAL_WEEKS)}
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
        {editing && (
                <aside className="pc-side pc-side-page card" ref={panelRef} aria-label="Session editor">
                    <div
                      className="pc-sidehead flex-between"
                      style={{ flexWrap: "wrap", gap: "10px" }}
                    >
                      <h3 style={{ color: "#FF6B1A" }}>
                        {editing.rest ? "Rest day" : editing.id ? "Edit session" : "New session"}
                      </h3>
                      <div className="flex gap-2">
                        {!editing.rest && (
                          <button className="btn btn-ghost btn-sm" onClick={() => setHandout(true)}>
                            Hand-out
                          </button>
                        )}
                        {editing.id && !editing.rest && (
                          <button
                            className="btn btn-ghost btn-sm"
                            disabled={isDirty}
                            title={isDirty ? "Save your changes to the session first" : ""}
                            onClick={() => setLogging(editing.id)}
                          >
                            Log session
                          </button>
                        )}
                        {editing.id && (
                          <button className="btn btn-danger btn-sm" onClick={del}>
                            {confirmDel ? "Confirm delete" : "Delete"}
                          </button>
                        )}
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={closeEditor}
                        >
                          {isDirty ? "Cancel" : "Close"}
                        </button>
                        <button
                          className="btn btn-primary btn-sm"
                          disabled={saving}
                          onClick={save}
                          style={{ opacity: saving ? 0.6 : 1 }}
                        >
                          {saving ? "Saving…" : "Save"}
                        </button>
                      </div>
                    </div>
                    <div className="pc-sidebody">
                      {formErr && (
                        <div
                          style={{
                            color: "#ff7070",
                            fontSize: "0.85rem",
                            marginBottom: "12px",
                          }}
                        >
                          {formErr}
                        </div>
                      )}
                      {editing.rest ? (
                        <>
                          <div className="mb-3">
                            <label htmlFor="cw-date">Date</label>
                            <input
                              id="cw-date"
                              type="date"
                              value={editing.date}
                              onChange={(e) => setEditing((p) => ({ ...p, date: e.target.value }))}
                              style={{ maxWidth: "220px" }}
                            />
                          </div>
                          <label htmlFor="cw-rest-note">Message to the client</label>
                          <textarea
                            id="cw-rest-note"
                            rows={5}
                            maxLength={MAX_REST_NOTE}
                            value={editing.restNote}
                            placeholder="e.g. Fill up on energy today, or go for a walk"
                            onChange={(e) => setEditing((p) => ({ ...p, restNote: e.target.value }))}
                          />
                          <div className="muted small" style={{ marginTop: "6px" }}>
                            {(editing.restNote || "").length}/{MAX_REST_NOTE} · The client sees this message on the rest day in My Plan.
                          </div>
                        </>
                      ) : (
                      <>
                      <TemplateBar
                        profile={profile}
                        authUser={authUser}
                        allowApply={!editing.id}
                        getCurrent={() => ({
                          title: editing.title,
                          blocks: editing.blocks,
                        })}
                        onApply={(t) =>
                          setEditing((p) => ({
                            ...p,
                            title: p.title || t.title,
                            blocks: t.blocks,
                          }))
                        }
                      />
                      {editing.id && (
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
                              setClip({ title: editing.title, blocks: editing.blocks });
                              setEditing(null);
                              notify("Copied. Click Paste on any day in the calendar.");
                            }}
                          >
                            Copy to paste in the calendar
                          </button>
                          <div
                            className="flex gap-2"
                            style={{ flexWrap: "wrap", alignItems: "center" }}
                          >
                            <select
                              aria-label="Copy to client"
                              value={copyClient || client.id}
                              onChange={(e) => setCopyClient(e.target.value)}
                              style={{ width: "auto", minWidth: "170px", flex: "1 1 170px" }}
                            >
                              {copyOptions.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.id === client.id ? `${c.name} (this client)` : c.name}
                                </option>
                              ))}
                            </select>
                            <input
                              type="date"
                              aria-label="Copy to date"
                              value={copyDate}
                              onChange={(e) => setCopyDate(e.target.value)}
                              style={{ width: "auto", minWidth: "150px", flex: "1 1 150px" }}
                            />
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              disabled={copyBusy}
                              onClick={copySession}
                            >
                              {copyBusy ? "Copying…" : "Copy"}
                            </button>
                          </div>
                          {copyMsg && (
                            <p className="small mt-2" style={{ color: "#c8bfb0" }}>
                              {copyMsg}
                            </p>
                          )}
                        </div>
                      )}
                      {workouts.some(
                        (w) => w.date === editing.date && w.id !== editing.id,
                      ) && (
                        <p className="muted small mb-3">
                          This day already has another session. A day can have at most
                          2.
                        </p>
                      )}
                      <div className="grid-2 mb-3">
                        <div>
                          <label htmlFor="cw-title">Title</label>
                          <input
                            id="cw-title"
                            value={editing.title}
                            onChange={(e) =>
                              setEditing((p) => ({ ...p, title: e.target.value }))
                            }
                            placeholder="e.g. Lower body strength"
                          />
                        </div>
                        <div>
                          <label htmlFor="cw-date">Date</label>
                          <input
                            id="cw-date"
                            type="date"
                            value={editing.date}
                            onChange={(e) =>
                              setEditing((p) => ({ ...p, date: e.target.value }))
                            }
                          />
                        </div>
                      </div>
                      {editing.blocks.map((block, idx) => (
                        <div
                          key={block.name}
                          data-block-card={block.name}
                          className="card card-orange mb-3"
                          style={flashBlock === block.name ? { boxShadow: "0 0 0 2px #FF6B1A, 0 0 24px rgba(255,107,26,0.45)", transition: "box-shadow 0.3s" } : undefined}
                        >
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
                              onClick={() => removeBlock(idx)}
                              aria-label={`Remove block ${idx + 1}`}
                            >
                              <Icon name="x" />
                            </button>
                          </div>
                          <div className="flex gap-2 mb-2" style={{ flexWrap: "wrap" }}>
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
                                onClick={() => setBlock(idx, templatePatch(name))}
                              >
                                {name}
                              </button>
                            ))}
                          </div>
                          <textarea
                            value={block.description}
                            onChange={(e) =>
                              setBlock(idx, { description: e.target.value })
                            }
                            placeholder="Block description…"
                            style={{ marginBottom: "8px" }}
                          />
                          <ResultFieldsEditor
                            block={block}
                            onChange={(patch) => setBlock(idx, patch)}
                            hasResults={!!editing.results?.[block.name]}
                          />
                          {editing.results?.[block.name] && (
                            <div className="mt-3">
                              <div
                                className="muted small"
                                style={{
                                  marginBottom: "8px",
                                  fontWeight: 700,
                                  textTransform: "uppercase",
                                  letterSpacing: "0.06em",
                                }}
                              >
                                Client's result
                              </div>
                              <ResultSummary
                                block={block}
                                results={editing.results[block.name]}
                                lookup={prevLookup}
                              />
                              {editing.id && commentsOf(editing).some((c) => c.block === block.name) && (
                                <div
                                  data-block-reply={block.name}
                                  style={flashBlock === block.name ? { borderRadius: 10, boxShadow: "0 0 0 2px #FF6B1A", transition: "box-shadow 0.3s" } : undefined}
                                >
                                  <ReplyBox
                                    key={`${editing.id}_${block.name}_reply`}
                                    reply={replyOf(workouts.find((x) => x.id === editing.id), block.name)}
                                    onSave={(t) => saveReply(editing.id, block.name, t)}
                                  />
                                </div>
                              )}
                            </div>
                          )}
                          {editing.id && (
                            <CoachLogResults
                              key={`${editing.id}_${block.name}`}
                              workoutId={editing.id}
                              block={block}
                              results={editing.results?.[block.name]}
                              done={!!workouts.find((w) => w.id === editing.id)?.doneBlocks?.[block.name]}
                              locked={isDirty}
                              onSaved={savedResults}
                            />
                          )}
                        </div>
                      ))}
                      {editing.blocks.length < 4 && (
                        <button className="btn btn-ghost btn-sm" onClick={addBlock}>
                          + Add Block
                        </button>
                      )}
                      </>
                      )}
                    </div>
                </aside>
              )}
      </div>

      <div className="section-header mb-3">
        <h4
          style={{
            fontFamily: "'Barlow Condensed',sans-serif",
            fontSize: "1rem",
            letterSpacing: "0.08em",
            color: "#8a7a6a",
          }}
        >
          UPCOMING SESSIONS
        </h4>
        <div className="section-line" />
      </div>
      {upcoming.length === 0 ? (
        <p className="muted small mb-4">
          Nothing scheduled yet. Click a day above to add a session.
        </p>
      ) : (
        <div className="mb-4">{upcoming.map(sessionRow)}</div>
      )}

      {recent.length > 0 && (
        <>
          <div className="section-header mb-3">
            <h4
              style={{
                fontFamily: "'Barlow Condensed',sans-serif",
                fontSize: "1rem",
                letterSpacing: "0.08em",
                color: "#8a7a6a",
              }}
            >
              RECENT SESSIONS
            </h4>
            <div className="section-line" />
          </div>
          {recent.map(sessionRow)}
        </>
      )}

      <ClientPrograms workouts={workouts} />
        </>
      )}

      {section === "results" && (
        <>
          <div className="card mb-4">
            <ProgressPanel entries={entriesFromWorkouts(workouts)} />
          </div>
          <div className="section-header mb-3">
            <h4 style={{ fontFamily: "'Barlow Condensed',sans-serif", fontSize: "1rem", letterSpacing: "0.08em", color: "#8a7a6a" }}>
              LATEST LOGGED SESSIONS
            </h4>
            <div className="section-line" />
          </div>
          {loggedRows.length === 0 ? (
            <p className="muted small mb-4">No results logged yet.</p>
          ) : (
            loggedRows.map((w) => sessionRow(w, true))
          )}
        </>
      )}

      {section === "checkins" && (
        <CheckInsPanel client={client} profile={profile} authUser={authUser} coachName={coachName} onPlan={onPlanCheckIns} focusId={focus && focus.checkInId} />
      )}
    </div>
  );
}
