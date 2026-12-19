// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { PDF } from "@libpdf/core";
import { buildRedactedPdf, loadPdfDocument, outwardMask } from "../src/pdf";
import { generateSampleDocument } from "../src/pdf/sample";
import type { PageData } from "../redakt-types";

const options = { filename: "test", stamp: "none" as const, watermark: "" };
const source: PageData = {
  dataUrl: "data:image/png;base64,test",
  width: 1200,
  height: 1600,
  widthPt: 600,
  heightPt: 800,
  textItems: [],
};
const png = Uint8Array.from(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aK1cAAAAASUVORK5CYII=",
    "base64",
  ),
);
function browserCanvas() {
  const fillRect = vi.fn();
  const context = { fillRect, drawImage: vi.fn() };
  vi.stubGlobal("document", {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => context,
      toBlob: (callback: (blob: Blob) => void) => callback(new Blob([png], { type: "image/png" })),
    }),
  });
  vi.stubGlobal(
    "Image",
    class {
      onload?: () => void;
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    },
  );
  return fillRect;
}
afterEach(() => vi.unstubAllGlobals());

describe("PDF pipeline", () => {
  it("creates a two-page searchable fictional sample", async () => {
    const sample = await generateSampleDocument();
    const pdf = await PDF.load(new Uint8Array(await sample.arrayBuffer()));
    expect(sample.name).toBe("Fieldwork_Studio_sample.pdf");
    expect(pdf.getPageCount()).toBe(2);
    expect(pdf.extractText().every((page) => page.text.includes("Maya Chen"))).toBe(true);
    expect(pdf.extractText()[0].text).toContain("GB82 WEST 1234 5698 7654 32");
    expect(pdf.getPage(0)?.width).toBeCloseTo(595.28, 1);
  });
  it("rounds masks outward and clips to the page", () => {
    expect(outwardMask({ pageIdx: 0, x: 2.8, y: 3.2, w: 4.5, h: 6.1 }, 100, 100)).toEqual({
      x: 2,
      y: 3,
      w: 6,
      h: 7,
    });
    expect(outwardMask({ pageIdx: 0, x: -3, y: -4, w: 8, h: 9 }, 100, 100)).toEqual({
      x: 0,
      y: 0,
      w: 5,
      h: 5,
    });
    expect(() => outwardMask({ pageIdx: 0, x: NaN, y: 1, w: 2, h: 3 }, 100, 100)).toThrow(
      "invalid coordinates",
    );
  });
  it("exports a fresh raster PDF with original dimensions and no searchable source", async () => {
    const fillRect = browserCanvas();
    const output = await buildRedactedPdf(
      [source, { ...source, widthPt: 800, heightPt: 600 }],
      [{ pageIdx: 0, x: 2.8, y: 3.2, w: 4.5, h: 6.1 }],
      options,
    );
    const pdf = await PDF.load(new Uint8Array(await output.arrayBuffer()));
    expect(pdf.getPageCount()).toBe(2);
    expect([pdf.getPage(0)?.width, pdf.getPage(0)?.height]).toEqual([600, 800]);
    expect([pdf.getPage(1)?.width, pdf.getPage(1)?.height]).toEqual([800, 600]);
    expect(pdf.extractText().map((page) => page.text)).toEqual(["", ""]);
    expect(fillRect).toHaveBeenCalledWith(2, 3, 6, 7);
  });
  it("actually requires the requested password to open the export", async () => {
    browserCanvas();
    const output = await buildRedactedPdf([source], [], { ...options, password: "testing-only-passphrase" });
    const bytes = new Uint8Array(await output.arrayBuffer());
    const closed = await PDF.load(bytes);
    expect(closed.isEncrypted).toBe(true);
    expect(closed.isAuthenticated).toBe(false);
    const opened = await PDF.load(bytes, { credentials: "testing-only-passphrase" });
    expect(opened.isAuthenticated).toBe(true);
    expect(opened.getPage(0)?.width).toBe(600);
  });
  it("rejects empty documents and missing page references", async () => {
    await expect(buildRedactedPdf([], [], options)).rejects.toThrow("Load a PDF");
    await expect(
      buildRedactedPdf([source], [{ pageIdx: 4, x: 1, y: 1, w: 1, h: 1 }], options),
    ).rejects.toThrow("missing page");
  });
  it("rejects oversized files and cancelled loads before importing the renderer", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      loadPdfDocument(new File(["test"], "test.pdf"), vi.fn(), controller.signal),
    ).rejects.toMatchObject({ name: "AbortError" });
    await expect(loadPdfDocument({ size: 41 * 1024 * 1024 } as File, vi.fn())).rejects.toThrow("40 MB");
  });
});
