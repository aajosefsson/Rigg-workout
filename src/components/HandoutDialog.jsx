import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "../handout.css";
import { BLOCK_COLORS } from "../lib/constants";
import { IMAGE_SLOT, buildHandout, columnsFor } from "../lib/handout";
import { BlocksEditor } from "./BlocksEditor";

const ImageIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="M21 16l-5-5-8 9" />
  </svg>
);

function SetBoxes({ block }) {
  if (!block.setBoxes.length) return null;
  // several sets: one column per set with its boxes stacked (kg above reps); one set: boxes side by side
  const multi = block.sets > 1;
  const cols = multi ? Math.min(block.sets, 6) : block.setBoxes.length;
  const sets = multi ? Array.from({ length: block.sets }, (_, i) => i + 1) : [0];
  return (
    <div className="ho-sets" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))` }}>
      {(multi ? sets : block.setBoxes).map((x, i) => (
        <div className="ho-set" key={i}>
          {multi ? (
            <>
              <span>Set {x}</span>
              {block.setBoxes.map((u) => <div className="ho-box" key={u}>{u}</div>)}
            </>
          ) : (
            <>
              <span>&nbsp;</span>
              <div className="ho-box">{x}</div>
            </>
          )}
        </div>
      ))}
    </div>
  );
}

function Block({ block, showImages }) {
  const hasBoxes = block.setBoxes.length > 0;
  return (
    <section className="ho-block">
      <div className="ho-bhead">
        <div className="ho-circle" style={{ background: BLOCK_COLORS[block.name] || "#FF6B1A" }}>{block.name}</div>
        <div className="ho-headline">{block.headline}</div>
      </div>
      {block.exercises.length > 0 ? (
        <>
          {block.notes.length > 0 && <p className="ho-notes" style={{ whiteSpace: "pre-wrap" }}>{block.notes.join("\n")}</p>}
          <div className="ho-grid" style={{ gridTemplateColumns: `repeat(${columnsFor(block.exercises.length, hasBoxes)}, minmax(0,1fr))` }}>
            {block.exercises.map((name, i) => (
              <div className="ho-card" key={i}>
                {showImages && <div className="ho-img"><ImageIcon />{IMAGE_SLOT}</div>}
                <div className="ho-ex"><b>{i + 1}.</b> {name}</div>
                <SetBoxes block={block} />
              </div>
            ))}
          </div>
        </>
      ) : (
        (block.notes.length > 0 || hasBoxes) && (
          <div className="ho-card" style={{ padding: 12 }}>
            {block.notes.length > 0 && <div className="ho-lines">{block.notes.join("\n")}</div>}
            <SetBoxes block={block} />
          </div>
        )
      )}
      {block.singles.length > 0 && (
        <div className="ho-singles">
          {block.singles.map((v) => (
            <label key={v}>{v}<span className="ho-box" /></label>
          ))}
        </div>
      )}
    </section>
  );
}

function Paper({ data, theme, opts, zoom, dateLabel }) {
  return (
    <div className="ho-paper" data-theme={theme} style={{ "--ho-zoom": zoom }}>
      <div className="ho-bar">
        <div className="ho-brand">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M13 2 L4 14 H11 L10 22 L20 9 H13 L13 2 Z" fill="#FF6B1A" /></svg>
          RIGG WORKOUT
        </div>
        <div className="ho-title">{data.title || "Pass"}{dateLabel && <small>{dateLabel}</small>}</div>
      </div>
      <div className="ho-body">
        {opts.fill && (
          <div className="ho-fill">
            <div style={{ flex: 1 }}>Namn<i /></div>
            <div style={{ width: 200 }}>Datum<i /></div>
          </div>
        )}
        {data.blocks.map((b) => <Block key={b.name} block={b} showImages={opts.images} />)}
        {opts.notes && (
          <div className="ho-notebox">
            <h4>ANTECKNINGAR</h4>
            <div><i /><i /><i /><i /></div>
          </div>
        )}
      </div>
    </div>
  );
}

// A printable sheet for one session. Works on a copy, so editing here never changes the session itself.
export function HandoutDialog({ session, dateLabel, onClose }) {
  const [title, setTitle] = useState(session.title || "");
  const [blocks, setBlocks] = useState(() => JSON.parse(JSON.stringify(session.blocks || [])));
  const [theme, setTheme] = useState("light");
  const [opts, setOpts] = useState({ images: true, fill: true, notes: true });
  const [zoom, setZoom] = useState(1);
  const previewRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    const el = previewRef.current;
    if (!el) return undefined;
    const fit = () => setZoom(Math.min(1, Math.max(0.3, (el.clientWidth - 32) / 794)));
    fit();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const data = buildHandout({ title, blocks });
  const flip = (k) => setOpts((o) => ({ ...o, [k]: !o[k] }));

  return createPortal(
    <div className="ho-overlay" role="dialog" aria-modal="true" aria-label="Hand-out">
      <div className="ho-controls">
        <div className="flex-between mb-3">
          <h3 style={{ color: "#FF6B1A", fontSize: "1.3rem" }}>Hand-out</h3>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>Close</button>
        </div>
        <button type="button" className="btn btn-primary mb-3" style={{ width: "100%" }} onClick={() => window.print()}>
          Print / Save as PDF
        </button>
        <p className="small muted mb-3">
          In the print window, choose “Save as PDF”. For the dark style, tick “Background graphics” so the colours come with.
        </p>

        <div className="small muted mb-2">Style</div>
        <div className="ho-seg">
          <button type="button" aria-pressed={theme === "light"} onClick={() => setTheme("light")}>Light – print</button>
          <button type="button" aria-pressed={theme === "dark"} onClick={() => setTheme("dark")}>Dark – send</button>
        </div>

        <label className="small muted" htmlFor="ho-title">Title</label>
        <input id="ho-title" value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} className="mb-2" />
        {[["images", "Image boxes per exercise"], ["fill", "Name and date lines"], ["notes", "Notes box"]].map(([k, label]) => (
          <label className="ho-opt" key={k}>
            <input type="checkbox" checked={opts[k]} onChange={() => flip(k)} /> {label}
          </label>
        ))}

        <div className="small muted mt-3 mb-2">Blocks and exercises on this sheet (the session itself is not changed)</div>
        <BlocksEditor blocks={blocks} onChange={setBlocks} />
      </div>
      <div className="ho-preview" ref={previewRef}>
        <Paper data={data} theme={theme} opts={opts} zoom={zoom} dateLabel={dateLabel} />
      </div>
    </div>,
    document.body,
  );
}
