import { BLOCK_COLORS, BLOCK_TEMPLATES, templatePatch } from "../lib/constants";
import { ResultFieldsEditor } from "./ResultFieldsEditor";
import { Icon } from "./Icon";

// Edits a list of blocks (A to D): description, quick templates and what the client should log.
// Controlled: blocks in, onChange(newBlocks) out.
export function BlocksEditor({ blocks, onChange }) {
  const setBlock = (i, patch) =>
    onChange(blocks.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  const removeBlock = (i) => onChange(blocks.filter((_, j) => j !== i));
  const addBlock = () => {
    const next = ["A", "B", "C", "D"].find((n) => !blocks.some((b) => b.name === n));
    if (next)
      onChange([...blocks, { name: next, description: "", variables: ["Rounds"] }]);
  };
  return (
    <div>
      {blocks.map((block, idx) => (
        <div key={block.name} className="card card-orange mb-3">
          <div className="flex-between mb-2">
            <span style={{ fontWeight: 700, color: BLOCK_COLORS[block.name] || "#FF6B1A" }}>
              Block {block.name}
            </span>
            <button
              type="button"
              className="btn btn-danger btn-xs"
              aria-label={`Remove block ${block.name}`}
              onClick={() => removeBlock(idx)}
            >
              <Icon name="x" />
            </button>
          </div>
          <div className="flex gap-2 mb-2" style={{ flexWrap: "wrap" }}>
            <span className="muted small" style={{ alignSelf: "center" }}>
              Templates:
            </span>
            {Object.keys(BLOCK_TEMPLATES).map((name) => (
              <button
                key={name}
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => setBlock(idx, templatePatch(name))}
              >
                {name}
              </button>
            ))}
          </div>
          <textarea
            aria-label={`Block ${block.name} description`}
            value={block.description}
            onChange={(e) => setBlock(idx, { description: e.target.value })}
            placeholder="Block description…"
            style={{ marginBottom: "8px" }}
          />
          <ResultFieldsEditor
            block={block}
            onChange={(patch) => setBlock(idx, patch)}
            hasResults={false}
          />
        </div>
      ))}
      {blocks.length < 4 && (
        <button type="button" className="btn btn-ghost btn-sm" onClick={addBlock}>
          + Add Block
        </button>
      )}
    </div>
  );
}
