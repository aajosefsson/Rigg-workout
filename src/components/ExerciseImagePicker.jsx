import { useRef, useState } from "react";
import { resizeToDataUrl } from "../lib/imageResize";
import { removeExerciseImage, saveExerciseImage } from "../hooks/useExerciseImages";
import { Icon } from "./Icon";

// One exercise: its picture (or an empty slot) with Add / Replace / Remove. Saved in the exercise library.
export function ExerciseImagePicker({ orgId, name, data }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setErr("");
    try {
      await saveExerciseImage(orgId, name, await resizeToDataUrl(file));
    } catch (ex) {
      setErr(ex.message && !/permission|insufficient/i.test(ex.message) ? ex.message : "Could not save the picture. Check your connection and permissions.");
    }
    setBusy(false);
  };
  const remove = async () => {
    setBusy(true);
    setErr("");
    try {
      await removeExerciseImage(orgId, name);
    } catch {
      setErr("Could not remove the picture.");
    }
    setBusy(false);
  };

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", flexWrap: "wrap" }}>
      <div
        style={{ width: 64, height: 48, flexShrink: 0, borderRadius: 8, overflow: "hidden", border: data ? "1px solid #3f2c1f" : "1.5px dashed #6b5a4a", display: "flex", alignItems: "center", justifyContent: "center", color: "#8a7a6a", fontSize: 11 }}
      >
        {data ? <img src={data} alt={`${name}`} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : "No image"}
      </div>
      <div style={{ flex: "1 1 120px", fontWeight: 600, minWidth: 0, overflowWrap: "anywhere" }}>{name}</div>
      <input ref={input} type="file" accept="image/*" hidden onChange={pick} aria-label={`Picture for ${name}`} />
      <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? "Saving…" : data ? "Replace" : "Add image"}
      </button>
      {data && !busy && (
        <button type="button" className="btn btn-ghost btn-sm" style={{ color: "#ff7070" }} onClick={remove} aria-label={`Remove picture for ${name}`}><Icon name="x" /></button>
      )}
      {err && <div role="alert" style={{ flexBasis: "100%", color: "#ff7070", fontSize: "0.8rem" }}>{err}</div>}
    </div>
  );
}
