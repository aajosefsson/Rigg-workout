import { useRef, useState } from "react";
import "../planner.css";
import { DAYS } from "../lib/dates";
import { BLOCK_COLORS } from "../lib/constants";
import { cellFree, cellSessions, stepCell, weekStats } from "../lib/calendarOps";
import { Icon } from "./Icon";

// Calendar grid: one row per week, one column per weekday, up to two sessions per day.
// It only shows and reports; the parent owns the data.
//   sessions   [{ id, week, weekday, title, blocks }]
//   weeks      number of rows to show
//   weekLabel  (week) => string
//   hasClip    true when a session is on the clipboard (empty days then offer "Paste")
//   onAddRest  optional (week, weekday): empty days then also offer a "Rest day" button
//   (a rest day is a session with rest: true and a restNote for the client; it takes the whole day)
//   templates  optional [{ id, name }]: empty days then offer a "Template…" picker that calls onAddFromTemplate
// Keyboard: arrow keys move between days, Enter opens a session or adds one, Ctrl/Cmd+C and +V copy and paste,
// Delete removes (onDelete). The parent decides what copy and delete mean.
export function PlannerCalendar({
  sessions,
  weeks,
  weekLabel = (w) => `Week ${w}`,
  dayLabel, // optional (week, weekday) => text shown in the corner of each day, e.g. "24" or "1 Dec"
  todayKey, // optional "week-weekday" of today
  copyHint = "Copy this week to the next (replaces it)",
  selectedId,
  hasClip,
  maxWeeks,
  templates = [],
  onSelect,
  onDrop,
  onAdd,
  onPaste,
  onCopy,
  onDelete,
  onAddFromTemplate,
  onAddRest,
  onCopyToNext,
  onRepeat,
  onAddWeek,
}) {
  const [over, setOver] = useState(null); // "week-weekday" while dragging over it
  const [dragId, setDragId] = useState(null);
  const [focusKey, setFocusKey] = useState(null); // the one day that is in the tab order
  const cellRefs = useRef({});
  const rovingKey = focusKey || todayKey || "1-0";

  const onCellKey = (e, week, weekday, here, free) => {
    const t = e.target;
    if (t.tagName === "SELECT" || t.tagName === "INPUT" || t.tagName === "TEXTAREA") return;
    const mod = e.ctrlKey || e.metaKey;
    const next = stepCell(week, weekday, e.key, weeks);
    if (next) {
      e.preventDefault();
      const k = `${next.week}-${next.weekday}`;
      setFocusKey(k);
      cellRefs.current[k]?.focus();
      return;
    }
    if (e.key.startsWith("Arrow")) return e.preventDefault();
    // the session the key applies to: the focused one, or the only one in this day
    const sid = t.dataset?.sid || (here.length === 1 ? here[0].id : null);
    if (e.key === "Enter" && t === e.currentTarget) {
      e.preventDefault();
      if (here[0]) onSelect(here[0].id);
      else if (free) onAdd(week, weekday);
    } else if ((e.key === "Delete" || e.key === "Backspace") && onDelete && sid) {
      e.preventDefault();
      onDelete(sid);
    } else if (mod && e.key.toLowerCase() === "c" && onCopy && sid) {
      e.preventDefault();
      onCopy(sid);
    } else if (mod && e.key.toLowerCase() === "v" && hasClip && free) {
      e.preventDefault();
      onPaste(week, weekday);
    }
  };

  const handleDrop = (e, week, weekday) => {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/plain") || dragId;
    setOver(null);
    setDragId(null);
    if (id) onDrop(id, week, weekday, e.altKey || e.ctrlKey || e.metaKey);
  };

  return (
    <div className="pc-scroll">
      <div className="pc-grid pc-head" role="row">
        <div />
        {DAYS.map((d) => (
          <div key={d} className="pc-dayname" role="columnheader">{d}</div>
        ))}
      </div>
      {Array.from({ length: weeks }, (_, i) => i + 1).map((week) => {
        const st = weekStats(sessions, week);
        return (
          <div key={week} className="pc-grid pc-week" role="row">
            <div className="pc-weekcol">
              <div className="pc-weektitle">{weekLabel(week)}</div>
              <div className="muted small">
                {st.count} session{st.count !== 1 ? "s" : ""}
              </div>
              {st.noRest && (
                <div className="small" style={{ color: "#ffb347" }} title="Every day of this week has a session">
                  ⚠ No rest day
                </div>
              )}
              {st.count > 0 && (
                <div className="pc-weekbtns">
                  {week < weeks && (
                    <button type="button" className="btn btn-ghost btn-xs" onClick={() => onCopyToNext(week)} title={copyHint}>
                      <Icon name="copy" /> Copy <Icon name="arrowDown" />
                    </button>
                  )}
                  {week < weeks && (
                    <button type="button" className="btn btn-ghost btn-xs" onClick={() => onRepeat(week)} title="Repeat this week over all following weeks">
                      <Icon name="repeat" /> Repeat
                    </button>
                  )}
                </div>
              )}
            </div>
            {DAYS.map((dayName, weekday) => {
              const key = `${week}-${weekday}`;
              const here = cellSessions(sessions, week, weekday);
              const free = cellFree(sessions, week, weekday);
              return (
                <div
                  key={key}
                  role="cell"
                  ref={(el) => {
                    cellRefs.current[key] = el;
                  }}
                  tabIndex={rovingKey === key ? 0 : -1}
                  aria-label={`${weekLabel(week)} ${dayName}${dayLabel ? " " + dayLabel(week, weekday) : ""}${here.length ? ": " + here.map((x) => x.title || "Untitled").join(", ") : ", free"}`}
                  onFocus={(e) => {
                    if (e.target === e.currentTarget) setFocusKey(key);
                  }}
                  onKeyDown={(e) => onCellKey(e, week, weekday, here, free)}
                  className={"pc-cell" + (over === key ? " pc-over" : "") + (todayKey === key ? " pc-today" : "")}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = e.altKey || e.ctrlKey || e.metaKey ? "copy" : "move";
                    if (over !== key) setOver(key);
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget)) setOver((o) => (o === key ? null : o));
                  }}
                  onDrop={(e) => handleDrop(e, week, weekday)}
                >
                  <div className="pc-mday">{dayName}{dayLabel ? ` ${dayLabel(week, weekday)}` : ""}{todayKey === key ? " · today" : ""}</div>
                  {dayLabel && <div className="pc-date">{dayLabel(week, weekday)}{todayKey === key ? " · today" : ""}</div>}
                  {here.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      data-sid={s.id}
                      draggable
                      className={"pc-session" + (s.rest ? " pc-rest" : "") + (s.id === selectedId ? " pc-selected" : "") + (dragId === s.id ? " pc-dragging" : "")}
                      aria-pressed={s.id === selectedId}
                      aria-label={`${weekLabel(week)} ${dayName}: ${s.rest ? "Rest day" : s.title || "Untitled session"}`}
                      onClick={() => onSelect(s.id)}
                      onDragStart={(e) => {
                        e.dataTransfer.setData("text/plain", s.id);
                        e.dataTransfer.effectAllowed = "copyMove";
                        setDragId(s.id);
                      }}
                      onDragEnd={() => {
                        setDragId(null);
                        setOver(null);
                      }}
                    >
                      <span className="pc-title">
                        {s.rest && <Icon name="moon" />}
                        {s.rest ? "Rest day" : s.title || "Untitled"}
                      </span>
                      {s.rest && s.restNote && <span className="pc-line">{s.restNote}</span>}
                      <span className="pc-bars">
                        {s.blocks.map((b) => (
                          <span key={b.name} className="pc-bar" style={{ background: BLOCK_COLORS[b.name] || "#FF6B1A" }} title={`Block ${b.name}`}>
                            {b.name}
                          </span>
                        ))}
                      </span>
                      {s.blocks[0]?.description && <span className="pc-line">{s.blocks[0].description}</span>}
                      {s.extra && <span className="pc-line" style={{ color: "#FF9A4D" }}>{s.extra}</span>}
                    </button>
                  ))}
                  {free && (
                    <div className={"pc-empty" + (here.length ? " pc-empty-small" : "")}>
                      <button type="button" className="pc-add" aria-label={`Add session ${weekLabel(week)} ${dayName}`} onClick={() => onAdd(week, weekday)}>
                        +
                      </button>
                      {onAddRest && here.length === 0 && (
                        <button
                          type="button"
                          className="pc-restbtn"
                          title="Add a rest day"
                          aria-label={`Add a rest day ${weekLabel(week)} ${dayName}`}
                          onClick={() => onAddRest(week, weekday)}
                        >
                          <Icon name="moon" />
                          <span className="pc-restlbl">Rest day</span>
                        </button>
                      )}
                      {hasClip && (
                        <button type="button" className="pc-paste" onClick={() => onPaste(week, weekday)}>
                          Paste
                        </button>
                      )}
                      {templates.length > 0 && onAddFromTemplate && (
                        <select
                          className="pc-tpl"
                          aria-label={`Add from a template ${weekLabel(week)} ${dayName}`}
                          value=""
                          onChange={(e) => {
                            const t = templates.find((x) => x.id === e.target.value);
                            if (t) onAddFromTemplate(week, weekday, t);
                          }}
                        >
                          <option value="">Template…</option>
                          {templates.map((t) => (
                            <option key={t.id} value={t.id}>{t.name}</option>
                          ))}
                        </select>
                      )}
                    </div>
                  )}
                  {over === key && <div className="pc-droplabel">Drop to move · hold Alt to copy</div>}
                </div>
              );
            })}
          </div>
        );
      })}
      <p className="muted small pc-keys">
        Keyboard: arrow keys move between days · Enter opens or adds · Ctrl+C / Ctrl+V copy and paste · Delete removes
      </p>
      {weeks < maxWeeks && (
        <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={onAddWeek}>
          + Add week
        </button>
      )}
    </div>
  );
}
