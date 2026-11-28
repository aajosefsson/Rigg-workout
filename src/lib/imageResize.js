import { IMAGE_MAX_CHARS, IMAGE_MAX_SIDE, IMAGE_PREFIX, fitSize } from "./exerciseImages";

// Reads a picture file and returns a small JPEG data URL (white behind transparent PNGs).
// Tries lower quality until it fits the size limit. Rejects with an Error that has a readable message.
export async function resizeToDataUrl(file) {
  if (!file || !/^image\//.test(file.type)) throw new Error("Choose a picture file (JPG, PNG or WebP).");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("Could not read that picture."));
      i.src = url;
    });
    const { w, h } = fitSize(img.naturalWidth, img.naturalHeight, IMAGE_MAX_SIDE);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    for (const q of [0.82, 0.7, 0.58, 0.45]) {
      const data = canvas.toDataURL("image/jpeg", q);
      if (data.startsWith(IMAGE_PREFIX) && data.length <= IMAGE_MAX_CHARS) return data;
    }
    throw new Error("That picture is too detailed to shrink enough. Try a smaller one.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
