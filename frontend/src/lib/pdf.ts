/* "Download PDF": turn the report card on the screen into an A4 PDF file, inside the browser (no server, works
   with English and Urdu text because the browser itself draws the letters). The two libraries (~150 KB
   compressed) are loaded only when a farmer asks for a PDF, so the app stays small on mobile data. */

const PAGE = { width: 210, height: 297, margin: 10 }; // A4 in millimetres

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("image"));
    image.src = src;
  });
}

/**
 * Where to end a page: the lowest "empty" pixel row (all pixels nearly the same colour) between `from` and `to`,
 * so a page break falls between two lines of text instead of through one. Falls back to `to`.
 * The outer 6% on each side is ignored, so the thin side borders of a box do not make every row inside it "busy".
 */
export function findCut(pixels: Uint8ClampedArray, width: number, from: number, to: number): number {
  const left = Math.floor(width * 0.06);
  const right = Math.ceil(width * 0.94);
  for (let y = to - 1; y > from; y -= 1) {
    const row = y * width * 4;
    let min = 255;
    let max = 0;
    for (let x = left; x < right; x += 2) {
      const grey = (pixels[row + x * 4] + pixels[row + x * 4 + 1] + pixels[row + x * 4 + 2]) / 3;
      if (grey < min) min = grey;
      if (grey > max) max = grey;
      if (max - min > 12) break;
    }
    if (max - min <= 12) return y;
  }
  return to;
}

/** Render `node` (the report card) to a multi-page A4 PDF and return it as a Blob. */
export async function reportPdf(node: HTMLElement, title: string): Promise<Blob> {
  const [{ toJpeg }, { jsPDF }] = await Promise.all([import("html-to-image"), import("jspdf")]);
  // show the PDF header, hide buttons (index.css) and open folded sections for the capture
  const folded = [...node.querySelectorAll("details")].filter((d) => !d.open);
  folded.forEach((d) => (d.open = true));
  node.dataset.pdf = "true";
  let dataUrl: string;
  try {
    dataUrl = await toJpeg(node, { quality: 0.9, pixelRatio: 2, backgroundColor: "#ffffff" });
  } finally {
    delete node.dataset.pdf;
    folded.forEach((d) => (d.open = false));
  }
  const image = await loadImage(dataUrl);
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("canvas");
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;

  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  pdf.setProperties({ title, creator: "CropDoc GB" });
  const usableWidth = PAGE.width - 2 * PAGE.margin;
  const mmPerPixel = usableWidth / canvas.width;
  const pagePixels = Math.floor((PAGE.height - 2 * PAGE.margin) / mmPerPixel);
  let top = 0;
  while (top < canvas.height) {
    let bottom = Math.min(canvas.height, top + pagePixels);
    if (bottom < canvas.height) bottom = findCut(pixels, canvas.width, top + Math.floor(pagePixels * 0.8), bottom);
    const slice = document.createElement("canvas");
    slice.width = canvas.width;
    slice.height = bottom - top;
    slice.getContext("2d")?.drawImage(canvas, 0, top, canvas.width, bottom - top, 0, 0, canvas.width, bottom - top);
    if (top > 0) pdf.addPage();
    pdf.addImage(slice.toDataURL("image/jpeg", 0.85), "JPEG", PAGE.margin, PAGE.margin, usableWidth, (bottom - top) * mmPerPixel);
    top = bottom;
  }
  return pdf.output("blob");
}

/** Save a Blob as a file (Android: goes to Downloads). */
export function saveFile(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** A safe file name: "CropDoc-Potato-Early-blight-2026-11-29.pdf". */
export function reportFileName(crop: string, disease: string, when: Date): string {
  const words = `${crop} ${disease}`.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `CropDoc-${words || "report"}-${when.toISOString().slice(0, 10)}.pdf`;
}
