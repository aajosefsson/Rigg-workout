import { useState } from "react";
import { doc, updateDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase";
import { ResultInputs } from "./ResultInputs";
import { saveKeys, describeFields } from "../lib/resultFields";

// The coach logs a block's results for the client (for example during a session together).
// It writes the same fields the client writes, so it shows up in both the coach's and the client's view.
export function CoachLogResults({ workoutId, block, results, done, locked, onSaved }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const start = () => {
    setDraft({ ...(results || {}) });
    setErr("");
    setOpen(true);
  };
  const save = async () => {
    const vals = {};
    saveKeys(block).forEach((k) => {
      const t = String(draft[k] ?? "").trim();
      if (t) vals[k] = t.slice(0, 200);
    });
    setBusy(true);
    setErr("");
    try {
      await updateDoc(doc(db, "clientWorkouts", workoutId), {
        [`results.${block.name}`]: vals,
        [`doneBlocks.${block.name}`]: true,
        updatedAt: serverTimestamp(),
      });
      onSaved(block.name, vals);
      setOpen(false);
    } catch {
      setErr("Could not save the results. Check your connection and try again.");
    }
    setBusy(false);
  };

  if (!open)
    return (
      <div className="mt-3">
        <button type="button" className="btn btn-ghost btn-sm" onClick={start}>
          {results || done ? "Edit logged results" : "Log results for the client"}
        </button>
      </div>
    );

  return (
    <div className="mt-3" style={{ border: "1px solid rgba(255,107,26,0.25)", borderRadius: "12px", padding: "14px" }}>
      <p className="muted small" style={{ marginBottom: "12px" }}>
        {describeFields(block).replace("Members log:", "Log for the client:")} The client sees it in their plan.
      </p>
      <ResultInputs
        block={block}
        idPrefix={`coach_${workoutId}_${block.name}`}
        getValue={(k) => draft[k] ?? ""}
        setValue={(k, v) => setDraft((p) => ({ ...p, [k]: v }))}
      />
      {locked && (
        <p className="small" style={{ color: "#FF9A4D", marginTop: "10px" }}>
          Save your changes to the session first, so the fields match.
        </p>
      )}
      {err && <p className="small" style={{ color: "#ff7070", marginTop: "10px" }}>{err}</p>}
      <div style={{ display: "flex", gap: "8px", marginTop: "12px", flexWrap: "wrap" }}>
        <button type="button" className="btn btn-primary" onClick={save} disabled={busy || locked}>
          {busy ? "Saving…" : "Save results"}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)} disabled={busy}>
          Cancel
        </button>
      </div>
    </div>
  );
}
