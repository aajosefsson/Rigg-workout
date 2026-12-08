import { useMemo, useState } from "react";
import { doc, updateDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase";
import { ResultInputs } from "./ResultInputs";
import { saveKeys, describeFields } from "../lib/resultFields";
import { BLOCK_COLORS } from "../lib/constants";
import { Icon } from "./Icon";

// Keys not in the block's current setup are kept untouched (logged under an earlier setup)
const keepOthers = (block, results) => {
  const known = new Set(saveKeys(block));
  return Object.fromEntries(Object.entries(results || {}).filter(([k]) => !known.has(k)));
};
const cleaned = (block, draft) => {
  const out = {};
  saveKeys(block).forEach((k) => {
    const t = String(draft[k] ?? "").trim();
    if (t) out[k] = t.slice(0, 200);
  });
  return out;
};

// A focused view for logging a whole session for the client, block by block (for example during a session together)
export function SessionLogger({ workout, clientName, dateLabel, onClose }) {
  const blocks = useMemo(() => workout.blocks || [], [workout.blocks]);
  const start = () => ({
    drafts: Object.fromEntries(blocks.map((b) => [b.name, { ...(workout.results?.[b.name] || {}) }])),
    flags: Object.fromEntries(blocks.map((b) => [b.name, !!workout.doneBlocks?.[b.name]])),
  });
  const [state, setState] = useState(start);
  const [saved, setSaved] = useState(() => JSON.stringify(start()));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const { drafts, flags } = state;
  const hasVals = (b) => Object.keys(cleaned(b, drafts[b.name] || {})).length > 0;
  const isDone = (b) => flags[b.name] || hasVals(b);
  const dirty = JSON.stringify(state) !== saved;
  const doneCount = blocks.filter(isDone).length;

  const setValue = (b, k, v) =>
    setState((s) => ({ ...s, drafts: { ...s.drafts, [b.name]: { ...s.drafts[b.name], [k]: v } } }));
  const toggleFlag = (b) => setState((s) => ({ ...s, flags: { ...s.flags, [b.name]: !s.flags[b.name] } }));

  const save = async () => {
    setBusy(true);
    setErr("");
    try {
      const update = { updatedAt: serverTimestamp() };
      blocks.forEach((b) => {
        const vals = { ...keepOthers(b, workout.results?.[b.name]), ...cleaned(b, drafts[b.name] || {}) };
        update[`results.${b.name}`] = vals;
        update[`doneBlocks.${b.name}`] = isDone(b);
      });
      await updateDoc(doc(db, "clientWorkouts", workout.id), update);
      setSaved(JSON.stringify(state));
    } catch {
      setErr("Could not save. Check your connection and try again.");
    }
    setBusy(false);
  };
  const close = () => {
    if (dirty && !window.confirm("Close without saving the results you entered?")) return;
    onClose();
  };

  return (
    <div>
      <div className="cp-head">
        <div>
          <h2 className="cp-name" style={{ fontSize: "1.8rem" }}>Log session</h2>
          <p className="muted small">{[clientName, dateLabel, workout.title].filter(Boolean).join(" · ")}</p>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={close}><Icon name="caretLeft" /> Back to the plan</button>
      </div>

      <div className="cs-bar">
        <div className="cs-meter">
          <div className="cs-meter-label">{doneCount} of {blocks.length} blocks logged</div>
          <div className="cs-meter-track" role="progressbar" aria-label="Blocks logged" aria-valuenow={doneCount} aria-valuemin={0} aria-valuemax={blocks.length}>
            <div className="cs-meter-fill" style={{ width: (blocks.length ? (doneCount / blocks.length) * 100 : 0) + "%" }} />
          </div>
        </div>
        <span className="cs-saved" aria-live="polite">{busy ? "Saving…" : dirty ? "Unsaved changes" : "All saved"}</span>
        <button className="btn btn-primary" onClick={save} disabled={busy || !dirty}>Save results</button>
      </div>
      {err && <div className="cs-err" role="alert">{err}</div>}

      {blocks.map((b) => {
        const lines = String(b.description || "").split("\n");
        const done = isDone(b);
        return (
          <section className="cs-sec" key={b.name}>
            <div className="flex-between" style={{ gap: 12, alignItems: "flex-start" }}>
              <h3 style={{ color: BLOCK_COLORS[b.name] || "#FF9A4D" }}>Block {b.name}{lines[0] ? ` · ${lines[0]}` : ""}</h3>
              <button
                type="button"
                className={`btn btn-sm ${done ? "btn-primary" : "btn-ghost"}`}
                style={{ minHeight: 44, whiteSpace: "nowrap" }}
                aria-pressed={done}
                disabled={hasVals(b)}
                title={hasVals(b) ? "Results are filled in, so the block counts as done" : ""}
                onClick={() => toggleFlag(b)}
              >
                {done ? <><Icon name="check" /> Block done</> : "Block done"}
              </button>
            </div>
            {lines.length > 1 && <p className="cs-note" style={{ whiteSpace: "pre-wrap" }}>{lines.slice(1).join("\n").trim()}</p>}
            <p className="muted small" style={{ margin: "6px 0 12px" }}>{describeFields(b).replace("Members log:", "Log for the client:")}</p>
            <ResultInputs
              block={b}
              idPrefix={`log_${workout.id}_${b.name}`}
              getValue={(k) => drafts[b.name]?.[k] ?? ""}
              setValue={(k, v) => setValue(b, k, v)}
            />
          </section>
        );
      })}
    </div>
  );
}
