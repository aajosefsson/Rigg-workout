import { addDays, DAYS, MONTHS } from "./dates";
import { commentsOf, isCommentSeen, replyOf } from "./replies";

// ─── What the coach dashboard shows, worked out from clients and their sessions ──
// Everything here is pure: give it the clients, their clientWorkouts and today's date.

export const SOON_DAYS = 7; // a plan "runs out soon" when its last planned session is this close
const RECENT_DAYS = 7; // "new" results and comments
const QUIET_DAYS = 10; // no result logged for this long, while sessions were planned

export const daysBetween = (a, b) =>
  Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 86400000);

const filled = (r) =>
  !!r &&
  typeof r === "object" &&
  Object.values(r).some((v) => v !== null && v !== undefined && String(v).trim() !== "");
export const hasResults = (w) =>
  !!w.results && typeof w.results === "object" && Object.values(w.results).some(filled);

// The client's own comment on the session ("" if none)
export const commentOf = (w) =>
  Object.values(w.results || {})
    .map((r) => (r && typeof r === "object" ? String(r.Comment ?? "").trim() : ""))
    .filter(Boolean)
    .join(" · ");

export const niceDate = (date) => {
  const d = new Date(date + "T12:00:00");
  return `${DAYS[(d.getDay() + 6) % 7]} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
};
export const dayLabel = (date, today) => {
  const n = daysBetween(today, date);
  return n === 0 ? "Today" : n === 1 ? "Tomorrow" : n === -1 ? "Yesterday" : DAYS[(new Date(date + "T12:00:00").getDay() + 6) % 7];
};
const clip = (s, n = 90) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;

// Flag types in urgency order (lower rank = more urgent)
export const FLAG_RANK = { "no-plan": 0, "plan-ended": 0, "plan-ending": 1, comment: 2, "no-activity": 3 };
export const FLAG_LABEL = {
  "no-plan": "No plan",
  "plan-ended": "Plan ended",
  "plan-ending": "Plan ending",
  comment: "Comment",
  "no-activity": "No activity",
};

export function buildDashboard({ clients, workouts: allWorkouts, today, soon = SOON_DAYS }) {
  const workouts = allWorkouts.filter((w) => !w.rest); // rest days are not training sessions
  const byClient = new Map(clients.map((c) => [c.id, { client: c, ws: [] }]));
  workouts.forEach((w) => byClient.get(w.clientId)?.ws.push(w));
  const recentFrom = addDays(today, -(RECENT_DAYS - 1));
  const windowFrom = addDays(today, -28);
  const missedFrom = addDays(today, -14);

  const rows = [...byClient.values()].map(({ client, ws }) => {
    const sorted = [...ws].sort((a, b) => a.date.localeCompare(b.date));
    const logged = sorted.filter(hasResults);
    const last = logged[logged.length - 1] || null;
    const next = sorted.find((w) => w.date >= today) || null;
    const lastPlanned = sorted.length ? sorted[sorted.length - 1].date : null;
    const daysLeft = lastPlanned === null ? null : daysBetween(today, lastPlanned);
    const plan =
      daysLeft === null ? "none" : daysLeft < 0 ? "ended" : daysLeft <= soon ? "ending" : "ok";

    const counted = sorted.filter((w) => w.date >= windowFrom && (w.date < today || hasResults(w)));
    const consistency = { planned: counted.length, done: counted.filter(hasResults).length };
    const missed = sorted.filter((w) => w.date < today && w.date >= missedFrom && !hasResults(w)).length;
    const daysSinceLog = last ? daysBetween(last.date, today) : null;
    const comments = logged
      .filter((w) => w.date >= recentFrom)
      .flatMap((w) => commentsOf(w).map((c) => ({ workout: w, block: c.block, text: c.text, reply: replyOf(w, c.block), seen: isCommentSeen(w, c.block) })));

    const flags = [];
    if (plan === "none")
      flags.push({ type: "no-plan", detail: "No sessions planned yet" });
    else if (plan === "ended")
      flags.push({ type: "plan-ended", detail: `Plan ended ${niceDate(lastPlanned)}` });
    else if (plan === "ending")
      flags.push({ type: "plan-ending", detail: `Last planned session is ${niceDate(lastPlanned)}` });
    // a comment needs attention until the coach has replied to it or marked it as read
    const unanswered = comments.filter((c) => !c.reply && !c.seen);
    if (unanswered.length)
      flags.push({
        type: "comment",
        detail: `"${clip(unanswered[unanswered.length - 1].text)}"`,
        workoutId: unanswered[unanswered.length - 1].workout.id,
        block: unanswered[unanswered.length - 1].block,
      });
    if (missed > 0 && (daysSinceLog === null || daysSinceLog >= QUIET_DAYS))
      flags.push({
        type: "no-activity",
        detail:
          daysSinceLog === null
            ? `${plural(missed, "planned session")} not logged`
            : `Nothing logged for ${plural(daysSinceLog, "day")}`,
      });
    flags.forEach((f) => (f.rank = FLAG_RANK[f.type]));

    return { client, last, next, lastPlanned, daysLeft, plan, consistency, missed, daysSinceLog, comments, flags };
  });

  const name = (c) => String(c.name || c.email || "");
  const bySeverity = (a, b) => (a.rank ?? 9) - (b.rank ?? 9) || (a.daysLeft ?? -9999) - (b.daysLeft ?? -9999) || a.name.localeCompare(b.name, "sv");

  const attention = rows
    .flatMap((r) => r.flags.map((f) => ({ ...f, clientId: r.client.id, name: name(r.client), daysLeft: r.daysLeft })))
    .sort(bySeverity);

  const clientName = new Map(clients.map((c) => [c.id, name(c)]));
  const results = workouts
    .filter((w) => byClient.has(w.clientId) && hasResults(w) && w.date >= recentFrom && w.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date) || String(clientName.get(a.clientId)).localeCompare(String(clientName.get(b.clientId)), "sv"))
    .map((w) => ({ id: w.id, clientId: w.clientId, name: clientName.get(w.clientId), title: w.title || "Session", date: w.date, comment: commentOf(w), commentBlock: commentsOf(w)[0]?.block }));

  const upcomingTo = addDays(today, 6);
  const upcoming = workouts
    .filter((w) => byClient.has(w.clientId) && w.date >= today && w.date <= upcomingTo)
    .sort((a, b) => a.date.localeCompare(b.date) || String(clientName.get(a.clientId)).localeCompare(String(clientName.get(b.clientId)), "sv"))
    .map((w) => ({ id: w.id, clientId: w.clientId, name: clientName.get(w.clientId), title: w.title || "Session", date: w.date }));

  const plans = rows
    .filter((r) => r.plan !== "ok")
    .map((r) => ({ clientId: r.client.id, name: name(r.client), plan: r.plan, daysLeft: r.daysLeft, lastPlanned: r.lastPlanned }))
    .sort((a, b) => (a.daysLeft ?? -9999) - (b.daysLeft ?? -9999) || a.name.localeCompare(b.name, "sv"));

  const comments = rows
    .flatMap((r) =>
      r.comments.map((c) => ({ clientId: r.client.id, name: name(r.client), date: c.workout.date, text: c.text, workout: c.workout, block: c.block, reply: c.reply, seen: c.seen })),
    )
    // still open (no reply, not marked as read) first, then newest
    .sort((a, b) => Number(!!(a.reply || a.seen)) - Number(!!(b.reply || b.seen)) || b.date.localeCompare(a.date));

  const stats = {
    newResults: results.length,
    upcoming: upcoming.length,
    plansEnding: plans.length,
    comments: comments.length,
  };
  return { rows, attention, results, upcoming, plans, comments, stats };
}

export const FILTERS = [
  ["attention", "Needs attention"],
  ["all", "All clients"],
  ["ending", "Plan ending"],
  ["comments", "Comments"],
  ["noactivity", "No activity"],
];

export const rowName = (r) => String(r.client.name || r.client.email || "");
const urgency = (r) => (r.flags.length ? Math.min(...r.flags.map((f) => f.rank)) : 9);

export function filterRows(rows, key) {
  const has = (r, t) => r.flags.some((f) => f.type === t);
  const keep = {
    attention: (r) => r.flags.length > 0,
    all: () => true,
    ending: (r) => r.plan !== "ok",
    comments: (r) => has(r, "comment"),
    noactivity: (r) => has(r, "no-activity"),
  }[key] || (() => true);
  return rows
    .filter(keep)
    .sort((a, b) => urgency(a) - urgency(b) || (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999) || rowName(a).localeCompare(rowName(b), "sv"));
}
export const filterCounts = (rows) =>
  Object.fromEntries(FILTERS.map(([k]) => [k, filterRows(rows, k).length]));
