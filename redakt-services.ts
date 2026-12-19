import type { ExportOptions, PageData, RedactionBox, RedactionReceipt } from "./redakt-types";
import { buildRedactedPdf, outwardMask } from "./src/pdf";

export { generateSampleDocument, loadPdfDocument } from "./src/pdf";
export { detectSensitiveRedactionBoxes } from "./src/review";

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  try {
    a.click();
  } finally {
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}

export function exportName(name: string): string {
  const clean = name
    .normalize("NFKD")
    .replace(/\.pdf$/i, "")
    .replace(/[^\w\s.-]+/g, "")
    .replace(/\s+/g, "_")
    .replace(/^\.+/, "")
    .slice(0, 80);
  return clean || "redacted_document";
}

export interface ExportResult {
  filename: string;
  receipt: RedactionReceipt | null;
}

/** Audit data is optional. Only the finished copy is hashed, never the source. */
export async function makeReceipt(
  output: Blob,
  pages: PageData[],
  boxes: RedactionBox[],
  opts: ExportOptions,
): Promise<RedactionReceipt> {
  const digest = await crypto.subtle.digest("SHA-256", await output.arrayBuffer());
  const outputSha256 = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
  const redactionsPerPage: Record<number, number> = {};
  const regions = boxes.map(({ pageIdx, x, y, w, h }) => {
    redactionsPerPage[pageIdx] = (redactionsPerPage[pageIdx] ?? 0) + 1;
    return { pageIdx, ...outwardMask({ pageIdx, x, y, w, h }, pages[pageIdx].width, pages[pageIdx].height) };
  });

  return {
    schema: "redakt.receipt.v1",
    generatedAt: new Date().toISOString(),
    documentName: exportName(opts.filename),
    pageCount: pages.length,
    redactionCount: boxes.length,
    redactionsPerPage,
    exporter: null,
    stamp: opts.stamp,
    watermarked: !!opts.watermark.trim(),
    passwordProtected: !!opts.password,
    outputSha256,
    regions,
  };
}

export async function exportRedactedPdf(
  pages: PageData[],
  boxes: RedactionBox[],
  opts: ExportOptions,
): Promise<ExportResult> {
  const output = await buildRedactedPdf(pages, boxes, opts);
  const receipt = opts.generateReceipt ? await makeReceipt(output, pages, boxes, opts) : null;
  const name = exportName(opts.filename);
  const filename = name + ".pdf";
  downloadBlob(output, filename);
  if (receipt) downloadReceipt(receipt);
  return { filename, receipt };
}

export function downloadReceipt(receipt: RedactionReceipt): void {
  const json = JSON.stringify(receipt, null, 2);
  downloadBlob(new Blob([json], { type: "application/json" }), receipt.documentName + ".receipt.json");
}
