import { useEffect, useState } from "react";
import { collection, doc, onSnapshot, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";
import { ReplyBox } from "../components/ReplyBox";
import { withCommentSeen, withReply } from "../lib/replies";
import { formatDate, todayStr } from "../lib/dates";
import { buildCheckIns } from "../lib/checkins";
import { StatusChip } from "../components/CheckInsPanel";
import { PlanCheckInsDialog } from "../components/PlanCheckInsDialog";
import {
  FILTERS,
  FLAG_LABEL,
  buildDashboard,
  dayLabel,
  filterCounts,
  filterRows,
  niceDate,
  rowName,
} from "../lib/dashboard";
import "../dashboard.css";
import { Icon } from "../components/Icon";

const TONE = {
  "no-plan": "dash-red",
  "plan-ended": "dash-red",
  "plan-ending": "dash-amber",
  comment: "dash-orange",
  "no-activity": "dash-amber",
};
const ACTION = {
  "no-plan": "Plan sessions",
  "plan-ended": "Extend plan",
  "plan-ending": "Extend plan",
  comment: "Read result",
  "no-activity": "Open client",
};
const planTone = (plan, left) =>
  plan === "none" || plan === "ended" || left <= 2 ? "#ffb3a6" : left <= 7 ? "#ffd08a" : "#9be39f";
const planBar = (plan, left) =>
  plan === "none" || plan === "ended" ? "0%" : `${Math.max(4, Math.min(100, (left / 7) * 100))}%`;
const planText = (plan, left) =>
  plan === "none" ? "No plan" : plan === "ended" ? "Ended" : left === 0 ? "Ends today" : `${left} day${left === 1 ? "" : "s"} left`;

// Loads clients and their sessions, then hands them to the Dashboard below.
// A coach sees their own clients; an admin sees everyone in the organization.
export function DashboardView({ profile, authUser, onOpenClient }) {
  const orgId = profile.orgId,
    uid = authUser.uid,
    isAdmin = profile.role === "admin";
  const [people, setPeople] = useState(null);
  const [workouts, setWorkouts] = useState(null);
  const [checkIns, setCheckIns] = useState(null);
  const [planOpen, setPlanOpen] = useState(false);
  const [err, setErr] = useState(false);
  const [tab, setTab] = useState("today");
  const [filter, setFilter] = useState("attention");
  const [coachFilter, setCoachFilter] = useState("all");

  useEffect(() => {
    const own = isAdmin ? [] : [where("coachId", "==", uid)];
    const unsubU = onSnapshot(
      query(collection(db, "users"), where("orgId", "==", orgId), ...own),
      (snap) => {
        setPeople(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setErr(false);
      },
      () => setErr(true),
    );
    const unsubW = onSnapshot(
      query(collection(db, "clientWorkouts"), where("orgId", "==", orgId), ...own),
      (snap) => {
        setWorkouts(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setErr(false);
      },
      () => setErr(true),
    );
    const unsubC = onSnapshot(
      query(collection(db, "checkIns"), where("orgId", "==", orgId), ...own),
      (snap) => setCheckIns(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => setCheckIns([]), // the rest of the dashboard still works if check-ins cannot load
    );
    return () => {
      unsubU();
      unsubW();
      unsubC();
    };
  }, [orgId, uid, isAdmin]);

  // Reply to a client's comment straight from the dashboard (an empty text removes the reply)
  const onReply = (c, text) =>
    updateDoc(doc(db, "clientWorkouts", c.workout.id), {
      replies: withReply(c.workout.replies, c.block, text, profile.name || authUser.email, new Date().toISOString()),
      updatedAt: serverTimestamp(),
    });

  // "Mark as read": the comment stops needing attention without a reply
  const onMarkRead = (c) =>
    updateDoc(doc(db, "clientWorkouts", c.workout.id), {
      commentsSeen: withCommentSeen(c.workout.commentsSeen, c.block, new Date().toISOString()),
      updatedAt: serverTimestamp(),
    });
  // Reply to a check-in straight from the dashboard
  const onCheckInReply = (c, text) =>
    updateDoc(doc(db, "checkIns", c.id), { coachReply: text.trim(), repliedAt: serverTimestamp(), updatedAt: serverTimestamp() });

  const coaches = (people || []).filter((p) => p.role === "coach" || p.role === "admin");
  const clients = (people || [])
    .filter((p) => p.role === "member" && p.active !== false)
    .filter((p) => coachFilter === "all" || p.coachId === coachFilter);
  const today = todayStr();
  const data = buildDashboard({ clients, workouts: workouts || [], today });
  const byId = Object.fromEntries(clients.map((c) => [c.id, c]));
  data.checkIns = buildCheckIns(checkIns || [], (id) => (byId[id] ? byId[id].name || byId[id].email || "" : ""), today);

  return (
    <>
    {planOpen && (
      <PlanCheckInsDialog clients={clients} profile={profile} authUser={authUser} onClose={() => setPlanOpen(false)} />
    )}
    <Dashboard
      onPlanCheckIns={() => setPlanOpen(true)}
      data={data}
      today={today}
      loading={people === null || workouts === null}
      err={err}
      tab={tab}
      setTab={setTab}
      filter={filter}
      setFilter={setFilter}
      coaches={isAdmin ? coaches : []}
      coachFilter={coachFilter}
      setCoachFilter={setCoachFilter}
      onOpenClient={onOpenClient}
      onReply={onReply}
      onMarkRead={onMarkRead}
      onCheckInReply={onCheckInReply}
    />
    </>
  );
}

export function Dashboard({
  data,
  today,
  loading,
  err,
  tab,
  setTab,
  filter,
  setFilter,
  coaches,
  coachFilter,
  setCoachFilter,
  onOpenClient,
  onReply,
  onMarkRead,
  onCheckInReply,
  onPlanCheckIns,
}) {
  const counts = filterCounts(data.rows);
  const goAll = (key) => {
    setFilter(key);
    setTab("all");
  };
  const dateLine = new Date(today + "T12:00:00").toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  return (
    <div className="page" style={{ maxWidth: "1200px" }}>
      <div className="dash-head">
        <div>
          <div className="dash-date">{dateLine}</div>
          <h1 className="dash-title">DASHBOARD</h1>
        </div>
        {coaches.length > 0 && (
          <div>
            <label htmlFor="dash-coach" className="small muted">Showing</label>
            <select id="dash-coach" className="dash-coach" value={coachFilter} onChange={(e) => setCoachFilter(e.target.value)}>
              <option value="all">All coaches</option>
              {coaches.map((c) => (
                <option key={c.id} value={c.id}>{c.name || c.email}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {err && (
        <div className="card mb-4" style={{ color: "#ff7070", fontSize: "0.85rem" }} role="alert">
          Could not load the dashboard. Check your connection and the Firestore rules.
        </div>
      )}

      <div className="dash-tabs" role="tablist" aria-label="Dashboard views">
        <button type="button" role="tab" aria-selected={tab === "today"} className={"dash-tab" + (tab === "today" ? " active" : "")} onClick={() => setTab("today")}>
          Today
        </button>
        <button type="button" role="tab" aria-selected={tab === "all"} className={"dash-tab" + (tab === "all" ? " active" : "")} onClick={() => setTab("all")}>
          All clients <span className="dash-count">{data.rows.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === "checkins"} className={"dash-tab" + (tab === "checkins" ? " active" : "")} onClick={() => setTab("checkins")}>
          Check-ins {data.checkIns.attention > 0 && <span className="dash-count">{data.checkIns.attention}</span>}
        </button>
      </div>

      {loading ? (
        <p className="muted">Loading…</p>
      ) : data.rows.length === 0 ? (
        <div className="card">
          <p className="muted">No clients yet. Invite a client under Clients and they will show up here.</p>
        </div>
      ) : tab === "today" ? (
        <TodayTab data={data} today={today} goAll={goAll} goCheckIns={() => setTab("checkins")} onPlan={onPlanCheckIns} onOpenClient={onOpenClient} onReply={onReply} onMarkRead={onMarkRead} />
      ) : tab === "checkins" ? (
        <CheckInsTab ci={data.checkIns} onPlan={onPlanCheckIns} onOpenClient={onOpenClient} onCheckInReply={onCheckInReply} />
      ) : (
        <AllTab data={data} counts={counts} filter={filter} setFilter={setFilter} onOpenClient={onOpenClient} />
      )}
    </div>
  );
}

function TodayTab({ data, today, goAll, goCheckIns, onPlan, onOpenClient, onReply, onMarkRead }) {
  const { stats } = data;
  const tiles = [
    { label: "New results", value: stats.newResults, sub: "last 7 days", color: "#FF9A4D", to: "all" },
    { label: "Sessions", value: stats.upcoming, sub: "next 7 days", color: "#f0ebe3", to: "all" },
    { label: "Plans ending", value: stats.plansEnding, sub: "within 7 days", color: "#ffd08a", to: "ending" },
    { label: "Comments", value: stats.comments, sub: "last 7 days", color: "#f0ebe3", to: "comments" },
    { label: "Check-ins", value: data.checkIns.week, sub: "this week", color: data.checkIns.needsReply.length ? "#FF9A4D" : "#f0ebe3", to: "checkins" },
  ];
  const attn = data.attention.slice(0, 5);
  return (
    <>
      <div className="dash-tiles">
        {tiles.map((t) => (
          <button key={t.label} type="button" className="dash-tile" onClick={() => (t.to === "checkins" ? goCheckIns() : goAll(t.to))}>
            <div className="dash-tile-label">{t.label}</div>
            <div>
              <span className="dash-tile-value" style={{ color: t.color }}>{t.value}</span>
              <span className="dash-tile-sub">{t.sub}</span>
            </div>
          </button>
        ))}
      </div>

      <div className="dash-cols">
        <div className="dash-main">
          <section className="dash-card dash-card-attn" aria-label="Needs attention">
            <div className="dash-card-head">
              <h2>Needs attention</h2>
              {data.attention.length > 0 && <span className="dash-badge">{data.attention.length}</span>}
              <button type="button" className="dash-link" onClick={() => goAll("attention")}>See all clients <Icon name="arrowRight" /></button>
            </div>
            {attn.length === 0 ? (
              <p className="dash-empty">Nothing needs your attention right now.</p>
            ) : (
              <div className="dash-list">
                {attn.map((a) => (
                  <div className="dash-attn-row" key={a.clientId + a.type}>
                    <span className={"dash-chip " + TONE[a.type]}>{FLAG_LABEL[a.type]}</span>
                    <div className="dash-who">
                      <div className="dash-name">{a.name}</div>
                      <div className="dash-sub">{a.detail}</div>
                    </div>
                    <button type="button" className="dash-btn" onClick={() => onOpenClient(a.clientId, a.workoutId ? { workoutId: a.workoutId, block: a.block } : undefined)}>{ACTION[a.type]}</button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="dash-card" aria-label="New results">
            <div className="dash-card-head">
              <h2>New results</h2>
              <button type="button" className="dash-link" onClick={() => goAll("all")}>
                {data.results.length > 5 ? <>See all {data.results.length} <Icon name="arrowRight" /></> : <>All clients <Icon name="arrowRight" /></>}
              </button>
            </div>
            {data.results.length === 0 ? (
              <p className="dash-empty">No results logged in the last 7 days.</p>
            ) : (
              data.results.slice(0, 5).map((r) => (
                <div className="dash-res-row" key={r.id}>
                  <div className="dash-who">
                    <div className="dash-name">{r.name}</div>
                    <div className="dash-sub">{r.title} · {dayLabel(r.date, today).toLowerCase()}</div>
                  </div>
                  {r.comment && <span className="dash-chip dash-orange">Comment</span>}
                  <button type="button" className="dash-btn" onClick={() => onOpenClient(r.clientId, { workoutId: r.id, block: r.comment ? r.commentBlock : undefined })}>Open</button>
                </div>
              ))
            )}
          </section>
        </div>

        <div className="dash-side">
          <section className="dash-card" aria-label="Plans running out">
            <h2>Plans running out</h2>
            <p className="dash-note">Clients with 7 days or less of planned sessions left.</p>
            {data.plans.length === 0 ? (
              <p className="dash-empty">All plans run for more than a week.</p>
            ) : (
              data.plans.slice(0, 5).map((p) => {
                const color = planTone(p.plan, p.daysLeft);
                return (
                  <div className="dash-plan" key={p.clientId}>
                    <div className="dash-plan-top">
                      <span>{p.name}</span>
                      <span style={{ color }}>{planText(p.plan, p.daysLeft)}</span>
                    </div>
                    <div className="dash-bar"><div className="dash-bar-fill" style={{ width: planBar(p.plan, p.daysLeft), background: color }} /></div>
                    <div className="dash-plan-foot">
                      <span className="dash-sub">{p.lastPlanned ? `${p.plan === "ended" ? "Ended" : "Ends"} ${niceDate(p.lastPlanned)}` : "Nothing planned"}</span>
                      <button type="button" className="dash-btn dash-btn-primary" onClick={() => onOpenClient(p.clientId)}>
                        {p.plan === "none" ? "Plan sessions" : "Extend plan"}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </section>

          <section className="dash-card" aria-label="Check-ins">
            <div className="dash-card-head">
              <h2>Check-ins</h2>
              {data.checkIns.attention > 0 && <span className="dash-badge">{data.checkIns.attention}</span>}
              <button type="button" className="dash-link" onClick={goCheckIns}>See all <Icon name="arrowRight" /></button>
            </div>
            <button type="button" className="dash-btn dash-btn-primary" style={{ marginBottom: 10 }} onClick={onPlan}>+ Plan check-ins</button>
            {data.checkIns.attention === 0 ? (
              <p className="dash-empty">No check-ins to send or reply to.</p>
            ) : (
              [...data.checkIns.needsReply, ...data.checkIns.toSend].slice(0, 4).map((c) => (
                <div className="dash-up-row" key={c.id}>
                  <div style={{ flex: 1 }}>{c.name} <span className="muted">· {formatDate(c.date).slice(0, -5)}</span></div>
                  <StatusChip status={c.status} />
                  <button type="button" className="dash-btn" onClick={() => onOpenClient(c.clientId)}>Open</button>
                </div>
              ))
            )}
          </section>

          <section className="dash-card" aria-label="Next 7 days">
            <h2 style={{ marginBottom: 12 }}>Next 7 days</h2>
            {data.upcoming.length === 0 ? (
              <p className="dash-empty">No sessions planned for the next 7 days.</p>
            ) : (
              data.upcoming.slice(0, 8).map((u) => (
                <div className="dash-up-row" key={u.id}>
                  <div className="dash-up-day">{dayLabel(u.date, today)}</div>
                  <div style={{ flex: 1 }}>{u.name} <span className="muted">· {u.title}</span></div>
                </div>
              ))
            )}
          </section>

          <section className="dash-card" aria-label="Latest comments">
            <h2 style={{ marginBottom: 8 }}>Latest comments</h2>
            {data.comments.length === 0 ? (
              <p className="dash-empty">No client comments in the last 7 days.</p>
            ) : (
              data.comments.slice(0, 5).map((c, i) => (
                <div key={`${c.workout.id}_${c.block}`} style={{ padding: "8px 0", borderTop: i ? "1px solid #3f2c1f" : "none" }}>
                  <div className="dash-sub">
                    <strong style={{ color: "#f0ebe3" }}>{c.name}</strong> · {dayLabel(c.date, today).toLowerCase()} · Block {c.block}
                  </div>
                  <div className="dash-quote">{c.text}</div>
                  <ReplyBox compact reply={c.reply} onSave={(t) => onReply(c, t)} />
                  <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginTop: 6 }}>
                    <button type="button" className="dash-link" onClick={() => onOpenClient(c.clientId, { workoutId: c.workout.id, block: c.block })}>
                      Open the session <Icon name="arrowRight" />
                    </button>
                    {!c.reply && !c.seen && (
                      <button type="button" className="dash-link" onClick={() => onMarkRead(c)}>
                        <Icon name="check" /> Mark as read
                      </button>
                    )}
                    {!c.reply && c.seen && <span className="dash-sub"><Icon name="check" /> Read</span>}
                  </div>
                </div>
              ))
            )}
          </section>
        </div>
      </div>
    </>
  );
}

// Read a client's answers and reply right here, so several check-ins can be answered in a row
function QuickReply({ c, onSend }) {
  const [text, setText] = useState(c.coachReply || "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const send = async () => {
    setBusy(true);
    setErr("");
    try {
      await onSend(c, text);
    } catch {
      setErr("Could not save the reply. Check your connection and try again.");
      setBusy(false);
    }
  };
  return (
    <div style={{ flexBasis: "100%", marginTop: 10 }}>
      {(c.questions || []).map((q) => (
        <div key={q.id} style={{ marginBottom: 8 }}>
          <div className="dash-sub">{q.text}</div>
          <div style={{ whiteSpace: "pre-wrap" }}>{c.answers?.[q.id] || <span className="muted">–</span>}</div>
        </div>
      ))}
      <label className="dash-sub" htmlFor={"qr-" + c.id}>Your reply to {c.name}</label>
      <textarea id={"qr-" + c.id} rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write feedback, plan changes or next steps…" />
      {err && <p className="small" style={{ color: "#ff7070" }} role="alert">{err}</p>}
      <button type="button" className="dash-btn dash-btn-primary" style={{ marginTop: 8 }} disabled={busy || !text.trim()} onClick={send}>
        {busy ? "Saving…" : "Save reply"}
      </button>
    </div>
  );
}

function CheckInGroup({ title, note, items, empty, onOpenClient, action, onQuickReply }) {
  const [openId, setOpenId] = useState(null);
  return (
    <section className="dash-card" aria-label={title}>
      <div className="dash-card-head">
        <h2>{title}</h2>
        {items.length > 0 && <span className="dash-badge">{items.length}</span>}
      </div>
      {note && <p className="dash-note">{note}</p>}
      {items.length === 0 ? (
        <p className="dash-empty">{empty}</p>
      ) : (
        items.map((c) => (
          <div className="dash-up-row" key={c.id} style={{ flexWrap: "wrap" }}>
            <div style={{ flex: 1 }}>{c.name} <span className="muted">· {formatDate(c.date)}</span></div>
            <StatusChip status={c.status} />
            {onQuickReply && (
              <button type="button" className="dash-btn dash-btn-primary" aria-expanded={openId === c.id} onClick={() => setOpenId(openId === c.id ? null : c.id)}>
                {openId === c.id ? "Close" : "Reply here"}
              </button>
            )}
            <button type="button" className={"dash-btn" + (onQuickReply ? "" : " dash-btn-primary")} onClick={() => onOpenClient(c.clientId, { section: "checkins", checkInId: c.id })}>
              {onQuickReply ? "Open client" : action}
            </button>
            {onQuickReply && openId === c.id && <QuickReply c={c} onSend={onQuickReply} />}
          </div>
        ))
      )}
    </section>
  );
}

function CheckInsTab({ ci, onPlan, onOpenClient, onCheckInReply }) {
  return (
    <>
    <div style={{ marginBottom: 16 }}>
      <button type="button" className="dash-btn dash-btn-primary" onClick={onPlan}>+ Plan check-ins</button>
    </div>
    <div className="dash-cols">
      <div className="dash-main">
        <CheckInGroup title="Answered – reply" note="Clients have filled in their check-in. Open the client to read and reply." items={ci.needsReply} empty="No unanswered check-ins." action="Read and reply" onOpenClient={onOpenClient} onQuickReply={onCheckInReply} />
        <CheckInGroup title="Ready to send" note="Due within 2 days or already past, not sent yet." items={ci.toSend} empty="Nothing to send right now." action="Send" onOpenClient={onOpenClient} />
      </div>
      <div className="dash-side">
        <CheckInGroup title="Waiting for client" items={ci.waiting} empty="No sent check-ins are waiting." action="Open" onOpenClient={onOpenClient} />
        <CheckInGroup title="Planned" items={ci.upcoming.slice(0, 8)} empty="No upcoming check-ins planned." action="Open" onOpenClient={onOpenClient} />
      </div>
    </div>
    </>
  );
}

function AllTab({ data, counts, filter, setFilter, onOpenClient }) {
  const rows = filterRows(data.rows, filter);
  // each client's most pressing check-in: reply first, then send, then waiting
  const ciOf = {};
  [...data.checkIns.waiting, ...data.checkIns.toSend, ...data.checkIns.needsReply].forEach((c) => (ciOf[c.clientId] = c));
  const summary = {
    attention: `${counts.attention} client${counts.attention === 1 ? "" : "s"} need attention.`,
    all: `${counts.all} active client${counts.all === 1 ? "" : "s"}.`,
    ending: `${counts.ending} client${counts.ending === 1 ? "" : "s"} have 7 days or less of planned sessions left. Extend their plans before they run out.`,
    comments: `${counts.comments} client${counts.comments === 1 ? "" : "s"} left a comment in the last 7 days.`,
    noactivity: `${counts.noactivity} client${counts.noactivity === 1 ? "" : "s"} have not logged anything for a while.`,
  }[filter];
  return (
    <>
      <p className="dash-summary">{summary}</p>
      <div className="dash-filters">
        {FILTERS.map(([k, label]) => (
          <button key={k} type="button" className={"dash-filter" + (filter === k ? " active" : "")} onClick={() => setFilter(k)}>
            {label}<span>{counts[k]}</span>
          </button>
        ))}
      </div>
      <div className="dash-table">
        <div className="dash-trow dash-thead">
          <div>Client</div><div>Last result</div><div>Next session</div><div>Plan ends</div><div>Last 4 weeks</div><div />
        </div>
        {rows.length === 0 && <p className="dash-empty" style={{ padding: "16px 20px" }}>No clients match this filter.</p>}
        {rows.map((r) => {
          const top = r.flags[0];
          const color = planTone(r.plan, r.daysLeft);
          const { planned, done } = r.consistency;
          const pct = planned ? Math.round((done / planned) * 100) : 0;
          return (
            <div className="dash-trow" key={r.client.id}>
              <div>
                <div className="dash-name">{rowName(r)}</div>
                {r.flags.map((f) => (
                  <span key={f.type} className={"dash-chip " + TONE[f.type]} style={{ marginTop: 4, marginRight: 4 }}>
                    {FLAG_LABEL[f.type]}
                  </span>
                ))}
                {ciOf[r.client.id] && (
                  <div style={{ marginTop: 4 }}>
                    <span className="dash-sub">Check-in </span>
                    <StatusChip status={ciOf[r.client.id].status} />
                  </div>
                )}
              </div>
              <div>
                {r.last ? <>{niceDate(r.last.date)}<div className="dash-sub">{r.last.title || "Session"}</div></> : <span className="dash-sub">None yet</span>}
              </div>
              <div>
                {r.next ? <>{niceDate(r.next.date)}<div className="dash-sub">{r.next.title || "Session"}</div></> : <span className="dash-sub">Nothing planned</span>}
              </div>
              <div>
                <div className="dash-plan-top"><span style={{ color }}>{planText(r.plan, r.daysLeft)}</span><span className="dash-sub">{r.lastPlanned ? niceDate(r.lastPlanned) : ""}</span></div>
                <div className="dash-bar dash-bar-thin"><div className="dash-bar-fill" style={{ width: planBar(r.plan, r.daysLeft), background: color }} /></div>
              </div>
              <div>
                {planned ? <>{done} of {planned}</> : <span className="dash-sub">No sessions yet</span>}
                <div className="dash-bar dash-bar-thin"><div className="dash-bar-fill" style={{ width: pct + "%", background: pct >= 75 ? "#9be39f" : pct >= 40 ? "#ffd08a" : "#ffb3a6" }} /></div>
              </div>
              <button type="button" className={"dash-btn" + (top && top.rank <= 1 ? " dash-btn-primary" : "")} onClick={() => onOpenClient(r.client.id, top && top.workoutId ? { workoutId: top.workoutId, block: top.block } : undefined)}>
                {top ? ACTION[top.type] : "Open client"}
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}
