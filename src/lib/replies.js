// The coach's reply to a client's comment on a block.
// clientWorkouts/{id}.replies    = { [blockName]: { text, at (ISO time), by (coach name) } }   written by staff
// clientWorkouts/{id}.repliesSeen = { [blockName]: at }                                          written by the client ("Got it")
export const MAX_REPLY = 1000;

export const cleanReplyText = (t) => String(t ?? "").trim().slice(0, MAX_REPLY);

// The client's comments on a session, one per block: [{ block, text }]
export const commentsOf = (w) =>
  Object.entries(w?.results || {})
    .map(([block, r]) => ({ block, text: r && typeof r === "object" ? String(r.Comment ?? "").trim() : "" }))
    .filter((c) => c.text);

export const replyOf = (w, block) => {
  const r = w?.replies?.[block];
  return r && typeof r === "object" && typeof r.text === "string" && r.text.trim() ? r : null;
};

// The new `replies` map with this block's reply set (or removed when the text is empty)
export const withReply = (replies, block, text, by, at) => {
  const next = { ...(replies || {}) };
  const clean = cleanReplyText(text);
  if (clean) next[block] = { text: clean, at, by: String(by || "").slice(0, 80) };
  else delete next[block];
  return next;
};

// A reply the client has not yet marked as read (an edited reply counts as new again)
export const isUnread = (w, block) => {
  const r = replyOf(w, block);
  return !!r && w?.repliesSeen?.[block] !== r.at;
};

// Every unread reply across the client's sessions, newest session first
export const unreadReplies = (workouts) =>
  (workouts || [])
    .flatMap((w) =>
      Object.keys(w.replies || {})
        .filter((block) => isUnread(w, block))
        .map((block) => ({
          workout: w,
          block,
          reply: replyOf(w, block),
          comment: String(w.results?.[block]?.Comment ?? "").trim(),
        })),
    )
    .sort((a, b) => b.workout.date.localeCompare(a.workout.date) || a.block.localeCompare(b.block));

export const withSeen = (w, block) => ({ ...(w?.repliesSeen || {}), [block]: replyOf(w, block)?.at ?? "" });

// The coach can mark a comment as read without replying: clientWorkouts/{id}.commentsSeen = { [blockName]: ISO time }
export const isCommentSeen = (w, block) => !!w?.commentsSeen?.[block];
export const withCommentSeen = (seen, block, at) => ({ ...(seen || {}), [block]: at });
