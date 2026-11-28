import { describe, it, expect } from "vitest";
import { exerciseNames, fitSize, imageDocId, imageLookup, isImageData } from "./exerciseImages";

describe("exerciseImages", () => {
  it("fits the longest side and never scales up", () => {
    expect(fitSize(1280, 960, 640)).toEqual({ w: 640, h: 480 });
    expect(fitSize(300, 900, 600)).toEqual({ w: 200, h: 600 });
    expect(fitSize(200, 100, 640)).toEqual({ w: 200, h: 100 });
  });
  it("makes one id per organization and exercise name", () => {
    expect(imageDocId("o1", "Front Squat")).toBe(imageDocId("o1", " front squat "));
    expect(imageDocId("o1", "Front Squat") === imageDocId("o2", "Front Squat")).toBe(false);
  });
  it("only accepts small jpeg data", () => {
    expect(isImageData("data:image/jpeg;base64,AAAA")).toBe(true);
    expect(isImageData("data:image/png;base64,AAAA")).toBe(false);
    expect(isImageData("data:image/jpeg;base64," + "A".repeat(200000))).toBe(false);
    expect(isImageData(null)).toBe(false);
  });
  it("looks up by name regardless of case", () => {
    const f = imageLookup([{ name: "Marklyft", data: "data:image/jpeg;base64,QQ" }, { name: "Bad", data: "x" }]);
    expect(f(" marklyft ")).toBe("data:image/jpeg;base64,QQ");
    expect(f("Bad")).toBeNull();
  });
  it("lists unique exercise names across blocks", () => {
    const n = exerciseNames([{ exercises: ["Marklyft", " "] }, { exercises: ["marklyft", "Rodd"] }, {}]);
    expect(n).toEqual(["Marklyft", "Rodd"]);
  });
});
