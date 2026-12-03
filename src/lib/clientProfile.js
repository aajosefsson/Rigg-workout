// ─── Client facts shown on the profile (age, height, weight) ───────────────────
export const LIMITS = { heightCm: [50, 250], weightKg: [20, 400] };

const isDate = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(s + "T12:00:00").getTime());

// Age in whole years on `today` ("" when the birth date is missing or in the future)
export function ageOn(birthDate, today) {
  if (!isDate(birthDate) || !isDate(today) || birthDate > today) return null;
  const [by, bm, bd] = birthDate.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

const num = (v) => {
  const s = String(v ?? "").trim().replace(",", ".");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
};

// Turns the form's text into what is saved. Empty fields are allowed (saved as null).
export function cleanFacts({ birthDate, heightCm, weightKg }, today) {
  const errors = {};
  const bd = String(birthDate || "").trim();
  if (bd && (!isDate(bd) || bd < "1900-01-01" || bd > today)) errors.birthDate = "Choose a valid birth date.";
  const h = num(heightCm);
  if (Number.isNaN(h) || (h !== null && (h < LIMITS.heightCm[0] || h > LIMITS.heightCm[1]))) errors.heightCm = `Height must be ${LIMITS.heightCm[0]}–${LIMITS.heightCm[1]} cm.`;
  const w = num(weightKg);
  if (Number.isNaN(w) || (w !== null && (w < LIMITS.weightKg[0] || w > LIMITS.weightKg[1]))) errors.weightKg = `Weight must be ${LIMITS.weightKg[0]}–${LIMITS.weightKg[1]} kg.`;
  const ok = Object.keys(errors).length === 0;
  return {
    ok,
    errors,
    value: ok ? { birthDate: bd || null, heightCm: h === null ? null : Math.round(h * 10) / 10, weightKg: w === null ? null : Math.round(w * 10) / 10 } : null,
  };
}
