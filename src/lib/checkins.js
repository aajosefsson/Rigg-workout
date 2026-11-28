import { addDays } from "./dates";

// ─── CHECK-INS: pure helpers (no Firebase) ─────────────────────────────────────
export const MAX_QUESTIONS = 20;
export const MAX_TEXT = 200;
export const MAX_ANSWER = 2000;
export const DUE_SOON_DAYS = 2; // a coach is reminded to send this many days ahead

// The template every check-in starts from. The coach can change it per check-in or save a new default.
export const DEFAULT_QUESTIONS = [
  { id: "week", text: "How did your training week go?" },
  { id: "plus", text: "What went well (+)?" },
  { id: "minus", text: "What was hard or did not go well (−)?" },
  { id: "body", text: "Physical status (energy, sleep, soreness, injuries)" },
  { id: "mind", text: "Mental status (stress, motivation, mood)" },
  { id: "next", text: "Thoughts and wishes for the coming week" },
];

let counter = 0;
export const newQuestionId = () => `q${Date.now().toString(36)}${(counter++).toString(36)}`;
export const copyQuestions = (list) => (list || []).map((q) => ({ id: q.id, text: q.text }));

// Trim, drop empty questions, cap length and count. Ids stay unique.
export function cleanQuestions(list) {
  const seen = new Set();
  const out = [];
  for (const q of list || []) {
    const text = String(q?.text ?? "").trim().slice(0, MAX_TEXT);
    if (!text) continue;
    let id = String(q.id || newQuestionId());
    if (seen.has(id)) id = newQuestionId();
    seen.add(id);
    out.push({ id, text });
    if (out.length >= MAX_QUESTIONS) break;
  }
  return out;
}

// Dates for a series: `count` check-ins, `everyWeeks` apart, starting at `first`
export function planDates(first, count, everyWeeks) {
  const n = Math.max(0, Math.min(Number(count) || 0, 26));
  const step = Math.max(1, Math.min(Number(everyWeeks) || 1, 8)) * 7;
  return Array.from({ length: n }, (_, i) => addDays(first, i * step));
}
// Skip dates the client already has a check-in on
export const newDatesOnly = (dates, existing) => {
  const have = new Set(existing.map((c) => c.date));
  return dates.filter((d) => !have.has(d));
};

export const isSent = (c) => c.sent === true;
export const isAnswered = (c) => !!c.answeredAt;
export const isReplied = (c) => !!(c.coachReply && c.coachReply.trim());

// draft = not sent · waiting = sent, client has not answered · answered = needs the coach's reply · done = replied
export function checkInStatus(c, today) {
  if (!isSent(c)) {
    if (c.date < today) return { key: "late", label: "Not sent", tone: "red" };
    if (c.date <= addDays(today, DUE_SOON_DAYS)) return { key: "tosend", label: "Send now", tone: "amber" };
    return { key: "planned", label: "Planned", tone: "grey" };
  }
  if (!isAnswered(c)) return { key: "waiting", label: c.date < today ? "Waiting (late)" : "Waiting for client", tone: c.date < today ? "amber" : "grey" };
  if (!isReplied(c)) return { key: "answered", label: "Answered – reply", tone: "orange" };
  return { key: "done", label: "Done", tone: "green" };
}

const millis = (t) => (t && t.toMillis ? t.toMillis() : 0);

// Dashboard summary. `nameOf(clientId)` gives the label for a client.
export function buildCheckIns(checkIns, nameOf, today) {
  const rows = checkIns
    .map((c) => ({ ...c, name: nameOf(c.clientId), status: checkInStatus(c, today) }))
    .filter((c) => c.name);
  const by = (key) => rows.filter((r) => r.status.key === key);
  const byDate = (a, b) => a.date.localeCompare(b.date);
  const needsReply = by("answered").sort((a, b) => millis(a.answeredAt) - millis(b.answeredAt));
  const toSend = [...by("late"), ...by("tosend")].sort(byDate);
  const waiting = by("waiting").sort(byDate);
  const upcoming = by("planned").sort(byDate);
  const done = by("done").sort((a, b) => b.date.localeCompare(a.date));
  return {
    needsReply,
    toSend,
    waiting,
    upcoming,
    done,
    attention: needsReply.length + toSend.length,
    week: rows.filter((r) => r.date >= today && r.date <= addDays(today, 6) && r.status.key !== "done").length,
  };
}

// For the client: unanswered sent check-ins, oldest first
export const openForClient = (list) => list.filter((c) => isSent(c) && !isAnswered(c)).sort((a, b) => a.date.localeCompare(b.date));
export const answeredForClient = (list) => list.filter((c) => isSent(c) && isAnswered(c)).sort((a, b) => b.date.localeCompare(a.date));

// Keep only answers to the questions of this check-in, trimmed and capped
export function cleanAnswers(questions, answers) {
  const out = {};
  for (const q of questions) {
    const v = String(answers?.[q.id] ?? "").trim().slice(0, MAX_ANSWER);
    if (v) out[q.id] = v;
  }
  return out;
}

// A reminder the coach can send from their own mail app (same idea as the invitation mail)
export function checkInMailto({ email, firstName, coachName, dateLabel, link }) {
  const subject = `Din check-in ${dateLabel}`;
  const body =
    `Hej ${firstName || ""}!\n\nDin check-in inför ${dateLabel} är redo. Fyll i den när du har tid, helst innan vi hörs:\n${link}\n\n` +
    `Logga in och öppna "My Plan" så ligger den överst.\n\nMvh\n${coachName}`;
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
