import { buildResultView } from "../lib/resultView";
import { shortDate } from "../lib/progress";

const LABEL = {
  fontSize: "0.72rem",
  letterSpacing: "0.06em",
  textTransform: "uppercase",
  color: "#b3a493",
  fontWeight: 600,
};
const PANEL = {
  background: "#24160e",
  border: "1px solid #3a2a1f",
  borderRadius: "12px",
  padding: "12px 14px",
};

function Delta({ delta }) {
  if (delta === null) return null;
  const up = delta > 0,
    down = delta < 0;
  return (
    <span
      style={{
        fontSize: "0.75rem",
        fontWeight: 700,
        padding: "2px 7px",
        borderRadius: "10px",
        background: up ? "rgba(125,222,125,0.14)" : down ? "rgba(255,156,156,0.14)" : "#3a2a1f",
        color: up ? "#8fe68f" : down ? "#ff9c9c" : "#b3a493",
      }}
    >
      {delta === 0 ? "same" : `${up ? "+" : ""}${delta}`}
    </span>
  );
}

function Stat({ label, children }) {
  return (
    <div style={PANEL}>
      <div style={LABEL}>{label}</div>
      <div style={{ fontSize: "1.5rem", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
        {children}
      </div>
    </div>
  );
}

// What a person logged for one block, laid out for reading (admin and coach side).
// lookup = makePrevLookup(...) so each set can show last time's value and the change.
export function ResultSummary({ block, results, lookup }) {
  const v = buildResultView(block, (k) => results?.[k], results, lookup);
  if (v.empty)
    return <p className="muted small">Nothing logged in this block yet.</p>;
  const { stats } = v;
  const muted = { fontSize: "0.8rem", color: "#b3a493", fontWeight: 400 };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
      {stats.total > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: "8px" }}>
          {stats.top !== null && (
            <Stat label="Heaviest set">
              <span style={{ color: "#FF9A4D" }}>{stats.top}</span> <span style={muted}>kg</span>
            </Stat>
          )}
          <Stat label="Sets logged">
            {stats.logged} <span style={muted}>of {stats.total}</span>
          </Stat>
          {stats.compared > 0 && (
            <Stat label={`Up vs ${stats.prevDate ? shortDate(stats.prevDate) : "last time"}`}>
              <span style={{ color: "#8fe68f" }}>{stats.up}</span>{" "}
              <span style={muted}>of {stats.compared} sets</span>
            </Stat>
          )}
        </div>
      )}

      {v.groups.map((g, gi) => (
        <section key={gi} aria-label={g.name || "Sets"} style={PANEL}>
          <div style={{ fontWeight: 600, marginBottom: "8px" }}>
            {g.name ? `${gi + 1}. ${g.name}` : "Sets"}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: "10px" }}>
            {g.sets.map((s) => (
              <div key={s.no}>
                {s.no > 0 && <div style={LABEL}>Set {s.no}</div>}
                <div style={{ fontSize: "1.1rem", fontWeight: 600, fontVariantNumeric: "tabular-nums", color: s.text ? "#f0ebe3" : "#8a7a6a" }}>
                  {s.text || "–"}
                </div>
                {s.was !== null && (
                  <div style={{ display: "flex", gap: "8px", alignItems: "center", marginTop: "2px" }}>
                    <span style={{ fontSize: "0.8rem", color: "#b3a493" }}>
                      was {s.was}
                    </span>
                    <Delta delta={s.delta} />
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      ))}

      {v.singles.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
          {v.singles.map((x) => (
            <span key={x.label} style={{ ...PANEL, padding: "8px 12px", fontSize: "0.9rem" }}>
              <span style={{ ...LABEL, marginRight: "8px" }}>{x.label}</span>
              <strong>{x.value}</strong>
            </span>
          ))}
        </div>
      )}

      {v.comment && (
        <details open style={PANEL}>
          <summary style={{ cursor: "pointer", fontSize: "0.9rem", fontWeight: 600, color: "#FF9A4D" }}>
            1 comment
          </summary>
          <p style={{ margin: "8px 0 0", lineHeight: 1.5 }}>{v.comment}</p>
        </details>
      )}

      {v.orphans.length > 0 && (
        <p className="small" style={{ color: "#b3a493", margin: 0 }}>
          Logged under an earlier setup:{" "}
          {v.orphans.map(([k, val]) => `${k} ${val}`).join(", ")}
        </p>
      )}
    </div>
  );
}
