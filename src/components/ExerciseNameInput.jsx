import { useId, useState } from "react";
import { useExerciseLibrary } from "../hooks/useExerciseLibrary";
import { searchExercises } from "../lib/exercises";
import { Icon } from "./Icon";
import "../exercise-input.css";

// Exercise name field for the coach: suggests exercises from the library while typing and shows
// whether the typed name has a video ("▶ video" or "no video"). Free text is still allowed.
export function ExerciseNameInput({ value, onChange, ariaLabel, placeholder = "Exercise name" }) {
  const { list, videoFor } = useExerciseLibrary();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const matches = open ? searchExercises(list, value, 6) : [];
  const exact = matches.length === 1 && matches[0].name.toLowerCase() === value.trim().toLowerCase();
  const show = open && matches.length > 0 && !exact;
  const hasText = value.trim().length > 0;
  const has = hasText && !!videoFor(value);

  const pick = (e) => {
    onChange(e.name);
    setOpen(false);
    setActive(-1);
  };
  const onKey = (ev) => {
    if (!show) return;
    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      setActive((a) => Math.min(a + 1, matches.length - 1));
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (ev.key === "Enter" && active >= 0) {
      ev.preventDefault();
      pick(matches[active]);
    } else if (ev.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div className="exin">
      <input
        aria-label={ariaLabel}
        aria-autocomplete="list"
        aria-expanded={show}
        aria-controls={listId}
        role="combobox"
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        maxLength={80}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={onKey}
      />
      {hasText && (
        <span className={`exin-mark ${has ? "has" : "none"}`} title={has ? "This exercise has a video in the library" : "No video in the library for this name"}>
          {has ? <><Icon name="play" /> video</> : "no video"}
        </span>
      )}
      {show && (
        <ul className="exin-list" id={listId} role="listbox">
          {matches.map((e, i) => (
            <li
              key={e.id}
              role="option"
              aria-selected={i === active}
              className={i === active ? "active" : ""}
              onMouseDown={(ev) => {
                ev.preventDefault();
                pick(e);
              }}
            >
              <span>{e.name}</span>
              {e.videoUrl && <Icon name="play" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
