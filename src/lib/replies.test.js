import { describe, it, expect } from "vitest";
import { MAX_REPLY, cleanReplyText, commentsOf, isUnread, replyOf, unreadReplies, withReply, withSeen } from "./replies";

const w = (over = {}) => ({
  id: "w1",
  date: "2026-12-01",
  results: { A: { Comment: " felt heavy ", Reps: "5" }, B: { Reps: "8" }, C: { Comment: "" } },
  ...over,
});

describe("replies", () => {
  it("finds the client's comments per block", () => {
    expect(commentsOf(w())).toEqual([{ block: "A", text: "felt heavy" }]);
    expect(commentsOf({})).toEqual([]);
  });
  it("trims and limits the reply text", () => {
    expect(cleanReplyText("  hej  ")).toBe("hej");
    expect(cleanReplyText(null)).toBe("");
    expect(cleanReplyText("x".repeat(MAX_REPLY + 50)).length).toBe(MAX_REPLY);
  });
  it("sets, replaces and removes a reply without touching the others", () => {
    const a = withReply({}, "A", " Bra jobbat ", "Anna", "t1");
    expect(a).toEqual({ A: { text: "Bra jobbat", at: "t1", by: "Anna" } });
    const b = withReply(a, "B", "Ok", "Anna", "t2");
    expect(Object.keys(b)).toEqual(["A", "B"]);
    expect(withReply(b, "A", "  ", "Anna", "t3")).toEqual({ B: { text: "Ok", at: "t2", by: "Anna" } });
    expect(a.A.text).toBe("Bra jobbat"); // the old map is left alone
  });
  it("reads a reply only when it has text", () => {
    expect(replyOf(w({ replies: { A: { text: "ja", at: "t1" } } }), "A").text).toBe("ja");
    expect(replyOf(w({ replies: { A: { text: " ", at: "t1" } } }), "A")).toBe(null);
    expect(replyOf(w(), "A")).toBe(null);
  });
  it("tracks what the client has not read", () => {
    const base = w({ replies: { A: { text: "ja", at: "t1" } } });
    expect(isUnread(base, "A")).toBe(true);
    const seen = { ...base, repliesSeen: withSeen(base, "A") };
    expect(isUnread(seen, "A")).toBe(false);
    const edited = { ...seen, replies: { A: { text: "ja!", at: "t2" } } };
    expect(isUnread(edited, "A")).toBe(true);
    expect(isUnread(w(), "A")).toBe(false);
  });
  it("lists unread replies, newest session first", () => {
    const old = w({ id: "w0", date: "2026-11-20", replies: { A: { text: "gammal", at: "t0" } } });
    const fresh = w({ replies: { A: { text: "ny", at: "t1" }, B: { text: "b", at: "t1" } }, repliesSeen: { B: "t1" } });
    const list = unreadReplies([old, fresh]);
    expect(list.map((x) => x.workout.id + x.block)).toEqual(["w1A", "w0A"]);
    expect(list[0].comment).toBe("felt heavy");
  });
});
