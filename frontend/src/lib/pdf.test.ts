import { describe, expect, it } from "vitest";

import { findCut, reportFileName } from "./pdf";

describe("findCut: page breaks fall between lines of text", () => {
  // a 4-pixel-wide image, 10 rows: rows 0-5 "text" (black/white stripes), rows 6-9 white
  const width = 4;
  const rows = 10;
  const pixels = new Uint8ClampedArray(width * rows * 4);
  for (let y = 0; y < rows; y += 1)
    for (let x = 0; x < width; x += 1) {
      const value = y < 6 && x < 2 ? 0 : 255; // left half dark: "text"
      pixels.set([value, value, value, 255], (y * width + x) * 4);
    }
  it("moves the cut up to an empty row", () => {
    expect(findCut(pixels, width, 2, 10)).toBe(9);
  });
  it("keeps the planned cut when no empty row is near", () => {
    expect(findCut(pixels, width, 1, 5)).toBe(5);
  });
});

describe("reportFileName", () => {
  it("is safe for every phone and computer", () => {
    expect(reportFileName("Corn (maize)", "Northern Leaf Blight", new Date("2026-11-29T10:00:00Z"))).toBe(
      "CropDoc-Corn-maize-Northern-Leaf-Blight-2026-11-29.pdf",
    );
  });
});
