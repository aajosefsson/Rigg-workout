import { useState } from "react";
import { useClientDocs, saveClientDoc, removeClientDoc } from "../hooks/useClientDocs";
import { MEASURE_FIELDS, cleanMeasurement, todayStr, withChanges } from "../lib/clientData";

const blank = () => ({ date: todayStr(), note: "" });

const fmtChange = (n) => (n > 0 ? `+${n}` : String(n));

export function ClientMeasurements({ client, profile, authUser }) {
  const { items, err } = useClientDocs("measurements", client, profile);
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [confirmId, setConfirmId] = useState(null);

  const submit = async () => {
    const r = cleanMeasurement(form);
    setErrors(r.errors);
    if (!r.ok) return;
    setBusy(true);
    setMsg("");
    try {
      await saveClientDoc("measurements", null, client, profile, authUser, r.value);
      setForm(blank());
    } catch {
      setMsg("Could not save the measurement.");
    }
    setBusy(false);
  };
  const remove = async (id) => {
    try {
      await removeClientDoc("measurements", id);
    } catch {
      setMsg("Could not delete the entry.");
    }
    setConfirmId(null);
  };

  if (err) return <div className="card" style={{ color: "#ff7070" }}>{err}</div>;
  if (!items) return <p className="muted small">Loading…</p>;
  const rows = withChanges(items);
  const used = MEASURE_FIELDS.filter((f) => rows.some((r) => typeof r[f.key] === "number"));

  return (
    <div>
      <div className="cs-sec">
        <h3>New measurement</h3>
        <p className="cs-note">Fill in only what you measured today.</p>
        <div className="cs-q">
          <label htmlFor="m-date">Date</label>
          <input id="m-date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          {errors.date && <p className="small" style={{ color: "#ff7070" }}>{errors.date}</p>}
        </div>
        <div className="cp-facts" style={{ marginTop: 14 }}>
          {MEASURE_FIELDS.map((f) => (
            <div key={f.key}>
              <label htmlFor={"m-" + f.key}>{f.label} ({f.unit})</label>
              <input id={"m-" + f.key} inputMode="decimal" style={{ width: "100%", boxSizing: "border-box" }} value={form[f.key] || ""} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
              {errors[f.key] && <p className="small" style={{ color: "#ff7070" }}>{errors[f.key]}</p>}
            </div>
          ))}
        </div>
        {errors.values && <p className="small" style={{ color: "#ff7070", marginTop: 8 }}>{errors.values}</p>}
        <div className="cs-q">
          <label htmlFor="m-note">Note (optional)</label>
          <input id="m-note" style={{ width: "100%", boxSizing: "border-box" }} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
        </div>
        <button className="btn btn-primary" style={{ marginTop: 14 }} onClick={submit} disabled={busy}>Save measurement</button>
        {msg && <p className="small" style={{ color: "#ff7070", marginTop: 8 }}>{msg}</p>}
      </div>

      {rows.length === 0 ? (
        <p className="muted small">No measurements yet.</p>
      ) : (
        <div className="cs-sec" style={{ overflowX: "auto" }}>
          <h3>History</h3>
          <p className="cs-note">Newest first. The small number is the change since the previous entry.</p>
          <table className="cs-table">
            <thead>
              <tr>
                <th>Date</th>
                {used.map((f) => <th key={f.key}>{f.label} ({f.unit})</th>)}
                <th>Note</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.date}</td>
                  {used.map((f) => (
                    <td key={f.key}>
                      {typeof r[f.key] === "number" ? (
                        <>
                          {r[f.key]}
                          {r.change[f.key] !== undefined && <span className="cs-delta"> {fmtChange(r.change[f.key])}</span>}
                        </>
                      ) : "–"}
                    </td>
                  ))}
                  <td>{r.note}</td>
                  <td>
                    {confirmId === r.id ? (
                      <button className="btn btn-danger btn-sm" onClick={() => remove(r.id)}>Confirm</button>
                    ) : (
                      <button className="btn btn-ghost btn-sm" onClick={() => setConfirmId(r.id)}>Delete</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
