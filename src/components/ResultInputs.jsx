import { BlockTimer } from "./BlockTimer";
import { useTimer } from "../hooks/useTimer";
import {
  DONE,
  SET_SHORT,
  isDetailed,
  blockSets,
  perSetVarsOf,
  singleVarsOf,
  entryKey,
  setNumbers,
  exerciseGroups,
  restOf,
  isTogether,
  togetherName,
} from "../lib/resultFields";
import { Icon } from "./Icon";

// Member side: the input fields for one block (per exercise and/or a row per set, as the coach asked for)
export function ResultInputs({ block, getValue, setValue, idPrefix }) {
  const timer = useTimer();
  const rest = restOf(block);
  const sets = blockSets(block);
  const per = perSetVarsOf(block);
  const singles = singleVarsOf(block);
  const groups = exerciseGroups(block);
  const setNos = setNumbers(block);
  const id = (k) => `${idPrefix}_${k.replace(/\W+/g, "_")}`;
  // with number boxes the buttons shrink to icons so the boxes keep their width
  const compact = per.length > 0;
  // set label | the number boxes (or one empty stretch) | Done | same-as-above
  const cols = `${sets > 1 ? "46px " : ""}${per.length ? `repeat(${per.length}, minmax(0, 1fr)) ` : ""}${compact ? "48px" : "88px"}${sets > 1 ? (compact ? " 44px" : " 76px") : ""}`;
  const headStyle = {
    fontSize: "0.7rem",
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.06em",
  };
  // number keypad on phones for the one-value-per-box fields (time needs ":" so it keeps the normal keyboard)
  const keypad = {
    "Weight (kg)": "decimal",
    "Distance (m)": "decimal",
    Reps: "numeric",
  };
  const copyPrev = (exNo, sn) =>
    per.forEach((v) =>
      setValue(entryKey(v, sn, exNo), getValue(entryKey(v, sn - 1, exNo))),
    );
  const row = (g, sn, showLabel, startsRest, rowCols) => (
              <div
                key={`${g.no}-${sn}`}
                style={{
                  display: "grid",
                  gridTemplateColumns: rowCols,
                  gap: "8px",
                  alignItems: "center",
                  marginBottom: "8px",
                }}
              >
                {sets > 1 && showLabel && (
                  <span className="muted small" style={{ fontWeight: 700 }}>
                    Set {sn}
                  </span>
                )}
                {per.map((v) => {
                  const k = entryKey(v, sn, g.no);
                  return (
                    <input
                      key={v}
                      id={id(k)}
                      style={{ padding: "8px" }}
                      value={getValue(k)}
                      placeholder={SET_SHORT[v]}
                      inputMode={keypad[v]}
                      autoComplete="off"
                      aria-label={`${g.name ? g.name + ", " : ""}${v}${sn ? `, set ${sn}` : ""}`}
                      onChange={(e) => setValue(k, e.target.value)}
                    />
                  );
                })}
                {(() => {
                  const dk = entryKey(DONE, sn, g.no);
                  const isDone = String(getValue(dk) ?? "").trim() !== "";
                  return (
                    <button
                      type="button"
                      className={`btn btn-sm ${isDone ? "btn-primary" : "btn-ghost"}`}
                      style={{ minHeight: "44px", width: "100%", padding: compact ? "0" : undefined, justifyContent: "center", whiteSpace: "nowrap" }}
                      aria-pressed={isDone}
                      aria-label={`${g.name ? g.name + ", " : ""}${sn ? `set ${sn}, ` : ""}done`}
                      onClick={() => {
                        setValue(dk, isDone ? "" : "1");
                        if (!isDone && startsRest && rest > 0 && !(timer.t?.kind === "stopwatch" && timer.t.running)) timer.start("countdown", rest, "Rest");
                      }}
                    >
                      {compact ? <Icon name="check" /> : isDone ? <><Icon name="check" /> Done</> : "Done"}
                    </button>
                  );
                })()}
                {sets > 1 &&
                  (sn > 1 ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      style={{ padding: "6px 8px", whiteSpace: "nowrap", minHeight: "44px", width: "100%", justifyContent: "center" }}
                      title={`Same as set ${sn - 1}`}
                      aria-label={`Copy set ${sn - 1} to set ${sn}${g.name ? ` for ${g.name}` : ""}`}
                      onClick={() => copyPrev(g.no, sn)}
                    >
                      {compact ? <Icon name="arrowUp" /> : <><Icon name="arrowUp" /> same</>}
                    </button>
                  ) : (
                    <span />
                  ))}
              </div>
  );
  const together = isTogether(block);
  const colsT = `${per.length ? `repeat(${per.length}, minmax(0, 1fr)) ` : ""}${compact ? "48px" : "88px"}${sets > 1 ? (compact ? " 44px" : " 76px") : ""}`;
  const lastNo = groups.length ? groups[groups.length - 1].no : 0;
  return (
    <>
      <BlockTimer timer={timer} rest={rest} />
      {together && per.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: colsT, gap: "8px", marginBottom: "6px" }}>
          {per.map((v) => (
            <span key={v} className="muted" style={headStyle}>
              {v}
            </span>
          ))}
          <span />
          {sets > 1 && <span />}
        </div>
      )}
      {together &&
        setNos.map((sn) => (
          <div key={sn} style={{ marginBottom: "16px" }}>
            <div style={{ fontWeight: 700, fontSize: "0.92rem", marginBottom: "8px", color: "#FF9A4D" }}>
              {sets > 1 ? `Set ${sn} · ` : ""}
              {togetherName(groups.length)}
            </div>
            {groups.map((g) => (
              <div key={g.no} style={{ marginBottom: "6px" }}>
                <div className="muted small" style={{ fontWeight: 700, marginBottom: "4px" }}>
                  {g.no}. {g.name}
                </div>
                {row(g, sn, false, g.no === lastNo, colsT)}
              </div>
            ))}
          </div>
        ))}
      {!together &&
        (per.length > 0 || isDetailed(block)) &&
        groups.map((g) => (
          <div key={g.no} style={{ marginBottom: "16px" }}>
            {g.name && (
              <div
                style={{
                  fontWeight: 700,
                  fontSize: "0.92rem",
                  marginBottom: "8px",
                }}
              >
                {g.name}
              </div>
            )}
            {per.length > 0 && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: cols,
                gap: "8px",
                marginBottom: "6px",
              }}
            >
              {sets > 1 && <span />}
              {per.map((v) => (
                <span key={v} className="muted" style={headStyle}>
                  {v}
                </span>
              ))}
              <span />
              {sets > 1 && <span />}
            </div>
            )}
            {setNos.map((sn) => row(g, sn, true, true, cols))}
          </div>
        ))}
      {singles.length > 0 && (
        <div className="grid-2">
          {singles.map((v) => (
            <div key={v}>
              <label htmlFor={id(v)}>{v}</label>
              <input
                id={id(v)}
                value={getValue(v)}
                onChange={(e) => setValue(v, e.target.value)}
                placeholder={`Enter ${v.toLowerCase()}`}
              />
            </div>
          ))}
        </div>
      )}
    </>
  );
}
