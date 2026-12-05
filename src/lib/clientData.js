// ─── Goals, measurements and notes on a client's profile ───────────────────────
export const GOAL_STATUS = { active: "Active", achieved: "Achieved", dropped: "Dropped" };

export const MEASURE_FIELDS = [
  { key: "weightKg", label: "Weight", unit: "kg", min: 20, max: 400 },
  { key: "bodyFatPct", label: "Body fat", unit: "%", min: 2, max: 60 },
  { key: "waistCm", label: "Waist", unit: "cm", min: 40, max: 250 },
  { key: "hipCm", label: "Hips", unit: "cm", min: 40, max: 250 },
  { key: "chestCm", label: "Chest", unit: "cm", min: 40, max: 250 },
  { key: "armCm", label: "Arm", unit: "cm", min: 10, max: 80 },
  { key: "thighCm", label: "Thigh", unit: "cm", min: 20, max: 120 },
];

export const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || "")) && !Number.isNaN(Date.parse(s));
export function todayStr(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
const dayNum = (s) => Math.round(Date.parse(s + "T00:00:00Z") / 86400000);

// "12 days left", "Today", "3 days overdue", or "" when there is no date
export function daysLeftText(target, today) {
  if (!isDate(target) || !isDate(today)) return "";
  const n = dayNum(target) - dayNum(today);
  if (n === 0) return "Today";
  if (n > 0) return `${n} day${n === 1 ? "" : "s"} left`;
  return `${-n} day${n === -1 ? "" : "s"} overdue`;
}

export function cleanGoal({ title, targetDate, note, status }) {
  const errors = {};
  const t = String(title || "").trim();
  if (!t) errors.title = "Write the goal.";
  else if (t.length > 120) errors.title = "Max 120 characters.";
  const td = String(targetDate || "").trim();
  if (td && !isDate(td)) errors.targetDate = "Use a date.";
  const n = String(note || "").trim();
  if (n.length > 1000) errors.note = "Max 1000 characters.";
  const st = status in GOAL_STATUS ? status : "active";
  const ok = Object.keys(errors).length === 0;
  return { ok, errors, value: ok ? { title: t, targetDate: td, note: n, status: st } : null };
}

// Values are typed as text; empty ones are left out. At least one value is needed.
export function cleanMeasurement(form) {
  const errors = {};
  const value = {};
  if (!isDate(form.date)) errors.date = "Pick a date.";
  let any = false;
  for (const f of MEASURE_FIELDS) {
    const raw = String(form[f.key] ?? "").trim().replace(",", ".");
    if (raw === "") continue;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < f.min || n > f.max) errors[f.key] = `${f.min}–${f.max} ${f.unit}`;
    else {
      value[f.key] = Math.round(n * 10) / 10;
      any = true;
    }
  }
  if (!any && Object.keys(errors).length === 0) errors.values = "Add at least one measurement.";
  const note = String(form.note || "").trim();
  if (note.length > 300) errors.note = "Max 300 characters.";
  const ok = Object.keys(errors).length === 0;
  return { ok, errors, value: ok ? { date: form.date, ...value, note } : null };
}

// Newest first, each row with the change since the previous (older) entry that has the same field
export function withChanges(list) {
  const sorted = [...list].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return sorted.map((row, i) => {
    const change = {};
    for (const f of MEASURE_FIELDS) {
      if (typeof row[f.key] !== "number") continue;
      const prev = sorted.slice(i + 1).find((r) => typeof r[f.key] === "number");
      if (prev) change[f.key] = Math.round((row[f.key] - prev[f.key]) * 10) / 10;
    }
    return { ...row, change };
  });
}

export function cleanNote(text) {
  const t = String(text || "").trim();
  if (!t) return { ok: false, error: "Write something first.", value: null };
  if (t.length > 4000) return { ok: false, error: "Max 4000 characters.", value: null };
  return { ok: true, error: "", value: t };
}

// Goals: active first (nearest date first), then achieved, then dropped
export function sortGoals(goals) {
  const rank = { active: 0, achieved: 1, dropped: 2 };
  return [...goals].sort(
    (a, b) =>
      (rank[a.status] ?? 0) - (rank[b.status] ?? 0) ||
      (a.targetDate || "9999").localeCompare(b.targetDate || "9999"),
  );
}
