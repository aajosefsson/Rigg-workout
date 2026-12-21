import { getMondayOfWeek } from "./dates";

// ─── Rehab helpers ─────────────────────────────────────────────────────────────
// Shown wherever a patient or a physio can write free text: no health data lives in this app.
export const NO_HEALTH_DATA_TEXT =
  "Don't write sensitive health information here. Diagnoses and anything that belongs in the medical record stays in Cosmic.";

// Where each kind of user starts after logging in
export const homeFor = (role) =>
  role === "admin" || role === "coach"
    ? "dashboard"
    : role === "physio"
      ? "patients"
      : role === "patient"
        ? "myrehab"
        : role === "member"
          ? "myplan"
          : "member";

// Roles that land on their own page when the app is first opened (everyone else lands on Home)
export const landsOnOwnPage = (role) =>
  role === "member" || role === "physio" || role === "patient";

// When a new invite stops working: seven days from now (in milliseconds)
export const inviteExpiryMs = () => Date.now() + 7 * 86400000;

// ─── Rehab plan and daily log (step 2) ─────────────────────────────────────────
// rehabPlans/{patientId} = { orgId, patientId, physioId, weeklyGoal, exercises: [{id, name, description}] }
// rehabLogs/{patientId}_{date} = { orgId, patientId, physioId, date, week, ticked: [exerciseId], total,
//   completed, comment, alert, updatedAt }   (one small document per patient and day)
export const MAX_EXERCISES = 30;
export const MAX_COMMENT = 500;
export const MAX_GOAL = 14;

// Ids are made here (not in a component) so a render stays pure
export const newExerciseId = () =>
  "e" + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);

export const cleanExercises = (list) =>
  (Array.isArray(list) ? list : [])
    .map((e) => ({
      id: String(e?.id || newExerciseId()),
      name: String(e?.name || "").trim().slice(0, 80),
      description: String(e?.description || "").trim().slice(0, 300),
    }))
    .filter((e) => e.name)
    .slice(0, MAX_EXERCISES);

// Checks what the physio typed; returns { ok, errors, value }
export const cleanPlan = ({ weeklyGoal, exercises }) => {
  const errors = {};
  const goal = Number(weeklyGoal);
  if (!Number.isInteger(goal) || goal < 1 || goal > MAX_GOAL)
    errors.weeklyGoal = `Choose a goal between 1 and ${MAX_GOAL} sessions per week.`;
  const clean = cleanExercises(exercises);
  if (clean.length === 0) errors.exercises = "Add at least one exercise.";
  return {
    ok: Object.keys(errors).length === 0,
    errors,
    value: { weeklyGoal: goal, exercises: clean },
  };
};

export const weekOf = (date) => getMondayOfWeek(date);
export const logIdOf = (patientId, date) => `${patientId}_${date}`;

// A finished session with exercises left unticked: the physio gets a notice
export const isPartial = (log) =>
  !!log && !!log.completed && (log.ticked || []).length < (log.total || 0);

// Builds the day document the patient saves. Only ids that are in the plan can be ticked.
export const makeLog = ({ plan, patient, date, ticked, completed, comment }) => {
  const ids = new Set((plan.exercises || []).map((e) => e.id));
  const t = [...new Set(ticked || [])].filter((id) => ids.has(id));
  const c = String(comment || "").trim().slice(0, MAX_COMMENT);
  const total = (plan.exercises || []).length;
  return {
    orgId: patient.orgId,
    patientId: patient.id,
    physioId: patient.physioId,
    date,
    week: weekOf(date),
    ticked: t,
    total,
    completed: !!completed,
    comment: c,
    alert: (!!completed && t.length < total) || c !== "",
  };
};

// How far a patient is this week: finished sessions against the weekly goal
export const weekProgress = (logs, goal) => {
  const done = (logs || []).filter((l) => l.completed).length;
  const g = Number(goal) || 0;
  return { done, goal: g, left: Math.max(g - done, 0), met: g > 0 && done >= g };
};

export const progressLabel = (p) =>
  p.goal ? `${p.done} of ${p.goal} this week` : `${p.done} this week (no goal set)`;

// What the physio's notice says
export const noticeText = (log) => {
  const parts = [];
  if (isPartial(log))
    parts.push(`did ${(log.ticked || []).length} of ${log.total} exercises`);
  if (log.comment) parts.push("left a comment");
  return parts.join(" and ");
};
