import { useState } from "react";
import "../reply.css";
import { MAX_REPLY } from "../lib/replies";

// The coach's reply to one client comment: shows the saved reply (Edit / Remove) or a box to write one.
// onSave(text) saves the reply, and an empty text removes it; it may throw if saving fails.
export function ReplyBox({ reply, onSave, compact = false }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const write = async (value, closeAfter) => {
    setBusy(true);
    setErr("");
    try {
      await onSave(value);
      if (closeAfter) setOpen(false);
    } catch {
      setErr("Could not save the reply. Check your connection and try again.");
    }
    setBusy(false);
  };

  if (open)
    return (
      <div className="rb">
        <textarea
          value={text}
          maxLength={MAX_REPLY}
          rows={compact ? 2 : 3}
          aria-label="Reply to the client"
          placeholder="Write a reply to the client…"
          onChange={(e) => setText(e.target.value)}
        />
        <div className="rb-actions">
          <button type="button" className="btn btn-primary btn-sm rb-btn" disabled={busy || !text.trim()} onClick={() => write(text, true)}>
            {busy ? "Saving…" : "Send reply"}
          </button>
          <button type="button" className="btn btn-ghost btn-sm rb-btn" disabled={busy} onClick={() => setOpen(false)}>
            Cancel
          </button>
          <span className="rb-count">{text.length}/{MAX_REPLY}</span>
        </div>
        {err && <div className="rb-err" role="alert">{err}</div>}
      </div>
    );

  if (reply)
    return (
      <div className="rb">
        <div className="rb-reply">
          <div className="rb-label">Your reply</div>
          <p className="rb-text">{reply.text}</p>
          <div className="rb-actions">
            <button
              type="button"
              className="btn btn-ghost btn-xs rb-btn"
              onClick={() => {
                setText(reply.text);
                setOpen(true);
              }}
            >
              Edit
            </button>
            <button type="button" className="btn btn-ghost btn-xs rb-btn" disabled={busy} onClick={() => write("", false)}>
              Remove
            </button>
          </div>
        </div>
        {err && <div className="rb-err" role="alert">{err}</div>}
      </div>
    );

  return (
    <div className="rb">
      <button
        type="button"
        className="btn btn-ghost btn-sm rb-btn"
        onClick={() => {
          setText("");
          setOpen(true);
        }}
      >
        Reply
      </button>
    </div>
  );
}
