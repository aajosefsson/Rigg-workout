import { exerciseId } from "./exercises";
import { normName } from "./progress";

// ─── Exercise images: one small picture per exercise name, kept per organization ───
// Pictures are shrunk in the browser and stored as text (a data URL) in Firestore, so they always
// come with a printed or saved hand-out and no file storage service is needed.
export const IMAGE_MAX_SIDE = 640; // longest side in pixels
export const IMAGE_MAX_CHARS = 200000; // size limit of the stored text (about 150 kB of picture)
export const IMAGE_PREFIX = "data:image/jpeg;base64,";

export const imageDocId = (orgId, name) => `${orgId}_${exerciseId(name)}`;
export const isImageData = (s) => typeof s === "string" && s.startsWith(IMAGE_PREFIX) && s.length <= IMAGE_MAX_CHARS;

// Scale (w, h) down so the longest side is at most `max`; never scales up
export function fitSize(w, h, max = IMAGE_MAX_SIDE) {
  const k = Math.min(1, max / Math.max(w, h, 1));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

// [{ name, data }] -> lookup by exercise name (case-insensitive), null when there is no picture
export const imageLookup = (list) => {
  const map = new Map();
  list.forEach((e) => isImageData(e.data) && map.set(normName(e.name), e.data));
  return (name) => map.get(normName(name)) || null;
};

// Unique exercise names (first spelling wins) across a list of blocks, in order
export function exerciseNames(blocks) {
  const seen = new Map();
  (blocks || []).forEach((b) =>
    (Array.isArray(b.exercises) ? b.exercises : []).forEach((e) => {
      const n = typeof e === "string" ? e.trim() : "";
      if (n && !seen.has(normName(n))) seen.set(normName(n), n);
    }),
  );
  return [...seen.values()];
}
