// @vitest-environment node
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { exportName, makeReceipt } from "../redakt-services";
import { buildRedactedPdf, outwardMask } from "../src/pdf";

const pages = [
  {
    dataUrl: "private-page",
    width: 500,
    height: 700,
    textItems: [{ text: "private@example.test", x: 4, y: 5, w: 12, h: 8 }],
  },
];
const box = { pageIdx: 0, x: 3.8, y: 4.1, w: 12.5, h: 9.2 };
const opts = {
  filename: "copy",
  password: "example-only",
  watermark: "private watermark",
  stamp: "none" as const,
};

describe("Export receipt", () => {
  it("records the actual raster mask and final bytes without embedding document or account details", async () => {
    const bytes = new Blob(["test-output"]);
    const receipt = await makeReceipt(bytes, pages, [box], opts);
    expect(receipt.outputSha256).toBe(createHash("sha256").update("test-output").digest("hex"));
    expect(receipt.regions).toEqual([{ pageIdx: 0, x: 3, y: 4, w: 14, h: 10 }]);
    expect(receipt.redactionsPerPage).toEqual({ 0: 1 });
    expect(receipt.exporter).toBeNull();
    expect(JSON.stringify(receipt)).not.toMatch(/private|example-only|@/);
  });
  it("refuses off-page or invalid marks instead of counting them", () => {
    expect(() => outwardMask({ ...box, x: 501 }, 500, 700)).toThrow("outside");
    expect(() => outwardMask({ ...box, y: -11 }, 500, 700)).toThrow("outside");
    expect(() => outwardMask({ ...box, w: -3 }, 500, 700)).toThrow("invalid");
  });
  it("rejects a blank or oversized password before rendering", async () => {
    for (const password of ["   ", "é".repeat(64)]) {
      await expect(buildRedactedPdf(pages, [box], { ...opts, password })).rejects.toThrow("password");
    }
  });
  it("normalizes the download name and avoids double extensions", () => {
    expect(exportName("  Contract Copy.pdf".trim())).toBe("Contract_Copy");
    expect(exportName(".pdf")).toBe("redacted_document");
    expect(exportName("../../")).toBe("redacted_document");
  });
});
