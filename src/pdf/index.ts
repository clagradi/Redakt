import type { ExportOptions, PageData, RedactionBox, TextItem } from "../../redakt-types";
import { RENDER_SCALE } from "../../redakt-constants";
export { generateSampleDocument } from "./sample";

const MAX_FILE_BYTES = 40 * 1024 * 1024;
const MAX_PAGES = 80;
const MAX_TOTAL_PIXELS = 120_000_000;

function checkAbort(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException("Document loading cancelled", "AbortError");
}

export async function loadPdfDocument(
  file: File,
  onProgress: (current: number, total: number) => void,
  signal?: AbortSignal,
): Promise<PageData[]> {
  if (file.size > MAX_FILE_BYTES) throw new Error("Choose a PDF smaller than 40 MB.");
  checkAbort(signal);
  const pdfjs = await import("pdfjs-dist");
  const { default: workerUrl } = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  checkAbort(signal);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const task = pdfjs.getDocument({ data: bytes });
  const abort = () => {
    void task.destroy().catch(() => undefined);
  };
  signal?.addEventListener("abort", abort, { once: true });
  try {
    const pdf = await task.promise;
    if (pdf.numPages > MAX_PAGES) throw new Error("Choose a PDF with 80 pages or fewer.");
    const out: PageData[] = [];
    let totalPixels = 0;
    for (let i = 1; i <= pdf.numPages; i++) {
      checkAbort(signal);
      onProgress(i, pdf.numPages);
      const page = await pdf.getPage(i);
      const physical = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: RENDER_SCALE });
      totalPixels += Math.ceil(viewport.width) * Math.ceil(viewport.height);
      if (viewport.width > 10000 || viewport.height > 10000 || totalPixels > MAX_TOTAL_PIXELS)
        throw new Error("This PDF is too large to edit in this browser. Split it into smaller documents.");
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("The browser cannot create a document preview.");
      try {
        await page.render({ canvasContext: ctx, canvas, viewport }).promise;
        checkAbort(signal);
        const content = await page.getTextContent();
        const textItems: TextItem[] = [];
        let lineId = 0;
        for (const item of content.items) {
          if (!("str" in item)) continue;
          const style = content.styles[item.fontName];
          const transform = pdfjs.Util.transform(viewport.transform, item.transform);
          const fontHeight = Math.hypot(transform[2], transform[3]);
          const angle = Math.atan2(transform[1], transform[0]);
          const ascent = style?.ascent ?? (style?.descent ? 1 + style.descent : 0.9);
          const topX = transform[4] + Math.sin(angle) * fontHeight * ascent;
          const topY = transform[5] - Math.cos(angle) * fontHeight * ascent;
          const loadedFont = page.commonObjs.has(item.fontName) ? page.commonObjs.get(item.fontName) : null;
          ctx.font = `${fontHeight}px ${loadedFont?.loadedName || style?.fontFamily || "sans-serif"}`;
          const measured = ctx.measureText(item.str).width;
          const width = item.width * viewport.scale;
          for (const match of item.str.matchAll(/\S+/gu)) {
            const start = measured
              ? (ctx.measureText(item.str.slice(0, match.index)).width / measured) * width
              : 0;
            const end = measured
              ? (ctx.measureText(item.str.slice(0, match.index + match[0].length)).width / measured) * width
              : width;
            const points = [
              [topX + Math.cos(angle) * start, topY + Math.sin(angle) * start],
              [topX + Math.cos(angle) * end, topY + Math.sin(angle) * end],
              [
                topX + Math.cos(angle) * start - Math.sin(angle) * fontHeight,
                topY + Math.sin(angle) * start + Math.cos(angle) * fontHeight,
              ],
              [
                topX + Math.cos(angle) * end - Math.sin(angle) * fontHeight,
                topY + Math.sin(angle) * end + Math.cos(angle) * fontHeight,
              ],
            ];
            const x = Math.min(...points.map((p) => p[0]));
            const y = Math.min(...points.map((p) => p[1]));
            textItems.push({
              text: match[0],
              x,
              y,
              w: Math.max(...points.map((p) => p[0])) - x,
              h: Math.max(...points.map((p) => p[1])) - y,
              lineId,
            });
          }
          if (item.hasEOL) lineId++;
        }
        out.push({
          dataUrl: canvas.toDataURL("image/png"),
          width: canvas.width,
          height: canvas.height,
          widthPt: physical.width,
          heightPt: physical.height,
          textItems,
        });
      } finally {
        canvas.width = canvas.height = 0;
        page.cleanup();
      }
    }
    return out;
  } catch (error) {
    checkAbort(signal);
    throw error;
  } finally {
    signal?.removeEventListener("abort", abort);
    await task.destroy();
  }
}

export function outwardMask(box: RedactionBox, width: number, height: number) {
  if (![box.x, box.y, box.w, box.h].every(Number.isFinite) || box.w <= 0 || box.h <= 0)
    throw new Error("A redaction has invalid coordinates.");
  const x = Math.max(0, Math.floor(box.x));
  const y = Math.max(0, Math.floor(box.y));
  const w = Math.min(width, Math.ceil(box.x + box.w)) - x;
  const h = Math.min(height, Math.ceil(box.y + box.h)) - y;
  if (w <= 0 || h <= 0)
    throw new Error("A mark falls outside the page. Check the marked areas and try again.");
  return { x, y, w, h };
}

export async function buildRedactedPdf(
  pages: PageData[],
  boxes: RedactionBox[],
  opts: ExportOptions,
): Promise<Blob> {
  if (!pages.length) throw new Error("Load a PDF before exporting.");
  if (boxes.some((box) => !Number.isInteger(box.pageIdx) || !pages[box.pageIdx]))
    throw new Error("A redaction refers to a missing page.");
  if (opts.password && (!opts.password.trim() || new TextEncoder().encode(opts.password).byteLength > 127)) {
    throw new Error("Choose a non-blank password up to 127 bytes.");
  }
  const { PDF } = await import("@libpdf/core");
  const pdf = PDF.create();
  pdf.setCreator("Redakt");
  for (const [pageIdx, source] of pages.entries()) {
    const canvas = document.createElement("canvas");
    canvas.width = source.width;
    canvas.height = source.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("The browser cannot flatten this document.");
    try {
      const image = new Image();
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error("The page preview could not be loaded."));
        image.src = source.dataUrl;
      });
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      // All marks are burned into one image. No source text, metadata or attachments are copied.
      if (opts.watermark.trim()) {
        ctx.save();
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate(-Math.PI / 6);
        ctx.globalAlpha = 0.12;
        ctx.fillStyle = "#24323b";
        ctx.font = `${canvas.width * 0.045}px sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText(opts.watermark.trim().slice(0, 100), 0, 0, canvas.width * 0.85);
        ctx.restore();
      }
      if (opts.stamp !== "none") {
        ctx.fillStyle = "#a03426";
        ctx.font = `bold ${canvas.width * 0.025}px sans-serif`;
        ctx.textAlign = "right";
        ctx.fillText(
          opts.stamp === "topSecret" ? "TOP SECRET" : opts.stamp.toUpperCase(),
          canvas.width - 35,
          40,
        );
      }
      ctx.fillStyle = "#000";
      for (const box of boxes.filter((box) => box.pageIdx === pageIdx)) {
        const mask = outwardMask(box, canvas.width, canvas.height);
        ctx.fillRect(mask.x, mask.y, mask.w, mask.h);
      }
      // Preserve source paper dimensions independently of the preview resolution.
      const widthPt = source.widthPt ?? source.width / RENDER_SCALE;
      const heightPt = source.heightPt ?? source.height / RENDER_SCALE;
      const page = pdf.addPage({ width: widthPt, height: heightPt });
      const png = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error("The page could not be flattened."))),
          "image/png",
        ),
      );
      const embedded = await pdf.embedPng(new Uint8Array(await png.arrayBuffer()));
      page.drawImage(embedded, { x: 0, y: 0, width: widthPt, height: heightPt });
      // Receipt carries the audit details without adding editable text over a redacted region.
    } finally {
      canvas.width = canvas.height = 0;
    }
  }
  if (opts.password) pdf.setProtection({ userPassword: opts.password, algorithm: "AES-256" });
  const bytes = await pdf.save();
  if (opts.password) {
    const saved = await PDF.load(bytes);
    if (!saved.isEncrypted || saved.isAuthenticated)
      throw new Error("The PDF could not be locked. No file was downloaded.");
  }
  return new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
}
