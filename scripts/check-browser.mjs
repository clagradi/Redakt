import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, mkdir } from "node:fs/promises";
import { PDF } from "@libpdf/core";
import { chromium } from "playwright";
import { preview } from "vite";

const config = JSON.parse(await readFile("vercel.json", "utf8"));
const headers = Object.fromEntries(config.headers[0].headers.map(({ key, value }) => [key, value]));
const server = await preview({
  preview: { host: "127.0.0.1", port: 0, headers },
  logLevel: "error",
});
const site = "http://127.0.0.1:" + server.httpServer.address().port;
const out = "output/playwright/";
await mkdir(out, { recursive: true });

let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1360, height: 860 }, acceptDownloads: true });
  const errors = [];
  const external = [];
  const requests = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("request", (req) => requests.push([req.method(), req.url()]));
  await page.context().route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === site || ["data:", "blob:"].includes(url.protocol)) return route.continue();
    external.push(url.origin);
    return route.abort();
  });
  page.setDefaultTimeout(10_000);
  const button = (name) => page.getByRole("button", { name, exact: typeof name === "string" });
  const dialog = page.getByRole("dialog");
  const boxes = page.locator(".page-wrap .redaction-box");
  const shot = (name) => page.screenshot({ path: out + name + ".png" });
  const checkWidth = async () => {
    const clips = await page.evaluate(() =>
      Array.from(document.querySelectorAll("body,.header,.toolbar,.toolbar-tools,.landing,.modal-body"))
        .filter((el) => el.scrollWidth > el.clientWidth + 1)
        .map((el) => el.className || el.tagName),
    );
    assert.deepEqual(clips, []);
  };

  try {
    await page.goto(site);
    await button("Open PDF").waitFor();
    await page.evaluate(() => document.fonts.ready);
    await shot("home");
    assert.ok(!requests.some(([, url]) => url.includes("pdf.worker")), "worker must be lazy");
    await button("Show original").click();
    await button("Show redactions").click();
    await page.setViewportSize({ width: 390, height: 844 });
    await checkWidth();
    await shot("mobile");
    await page.setViewportSize({ width: 1360, height: 860 });
    await button("Try the sample PDF").click();
    await page.getByRole("main", { name: "PDF editor" }).waitFor();
    assert.equal(await page.locator(".page-img").count(), 2);
    assert.ok(requests.some(([, url]) => url.includes("pdf.worker") && url.endsWith(".mjs")));
    await shot("editor");

    // Draw and erase using real pointer coordinates, then cancel a second drawing.
    await button("Draw").click();
    const sheet = await page.locator(".page-wrap").first().boundingBox();
    await page.mouse.move(sheet.x + 78, sheet.y + 32);
    await page.mouse.down();
    await page.mouse.move(sheet.x + 158, sheet.y + 60);
    await page.mouse.up();
    assert.equal(await boxes.count(), 1);
    await button("Erase").click();
    await page.mouse.click(sheet.x + 100, sheet.y + 40);
    assert.equal(await boxes.count(), 0);
    await button("Draw").click();
    await page.mouse.move(sheet.x + 78, sheet.y + 32);
    await page.mouse.down();
    await page.mouse.move(sheet.x + 188, sheet.y + 75);
    await page.keyboard.press("Escape");
    await page.mouse.up();
    assert.equal(await boxes.count(), 0);

    await button("Find").click();
    await page.getByLabel("Find text").fill("Maya Chen");
    await page.getByText("6 matches").waitFor();
    await button("Redact all").click();
    assert.equal(await boxes.count(), 12);
    await button("Undo").click();
    assert.equal(await boxes.count(), 0);
    await button("Redo").click();
    assert.equal(await boxes.count(), 12);
    await button("Undo").click();

    await button("Detect details").click();
    await page.getByRole("dialog", { name: "Review suggestions" }).waitFor();
    assert.equal(await boxes.count(), 0);
    await shot("review");
    await page.keyboard.press("Escape");
    assert.equal(await boxes.count(), 0);
    await button("Detect details").click();
    await dialog.getByRole("checkbox", { name: /^Select all/ }).uncheck();
    await dialog.getByRole("checkbox", { name: /^Email addresses/ }).check();
    await dialog.getByRole("checkbox", { name: /^Bank accounts/ }).check();
    await button("Redact selected (5)").click();
    assert.equal(await boxes.count(), 10);
    assert.equal(await page.locator(".thumbnail .redaction-box").count(), 10);
    await shot("marked");
    await button("Detect details").click();
    assert.equal(await dialog.getByRole("checkbox", { name: /^Email addresses/ }).count(), 0);
    await button("Cancel").click();

    // This test must never send a real login request or use a production account.
    await button("Export (10)").click();
    const local = button("Continue locally");
    assert.ok(await local.isVisible(), "Build the smoke test without Supabase environment variables.");
    await dialog.getByLabel("Email").fill("qa@invalid");
    await local.click();
    await dialog.getByRole("alert").filter({ hasText: "Invalid email address" }).waitFor();
    await dialog.getByLabel("Email").fill("qa@example.test");
    await local.click();
    await dialog.waitFor({ state: "hidden" });
    await button("Export (10)").click();
    await dialog.getByLabel("Download a receipt", { exact: false }).check();
    await shot("export");
    const pdfDownload = page.waitForEvent("download", (d) => d.suggestedFilename().endsWith(".pdf"));
    const jsonDownload = page.waitForEvent("download", (d) => d.suggestedFilename().endsWith(".json"));
    await button("Export PDF").click();
    const [download, receiptDownload] = await Promise.all([pdfDownload, jsonDownload]);
    const pdfBytes = await readFile(await download.path());
    const receipt = JSON.parse(await readFile(await receiptDownload.path(), "utf8"));
    assert.equal(receipt.redactionCount, 10);
    assert.equal(receipt.exporter, null);
    assert.equal(receipt.outputSha256, createHash("sha256").update(pdfBytes).digest("hex"));
    assert.doesNotMatch(JSON.stringify(receipt), /example\.(com|test)|GB82|Maya/);
    const plain = await PDF.load(pdfBytes);
    assert.equal(plain.getPageCount(), 2);
    assert.ok(plain.extractText().every((p) => p.text.trim() === ""));
    assert.ok(Math.abs(plain.getPage(0).width - 595.28) < 0.1);
    assert.equal(plain.isEncrypted, false);

    await button("Export (10)").click();
    await dialog.getByLabel("Download a receipt", { exact: false }).uncheck();
    await dialog.getByLabel("Password to open the PDF").fill("local-demo-only");
    const encryptedDownload = page.waitForEvent("download");
    await button("Export PDF").click();
    const encryptedBytes = await readFile(await (await encryptedDownload).path());
    const locked = await PDF.load(encryptedBytes);
    assert.equal(locked.isEncrypted, true);
    assert.equal(locked.isAuthenticated, false);
    const reopened = await PDF.load(encryptedBytes, { credentials: "local-demo-only" });
    assert.equal(reopened.isAuthenticated, true);
    assert.equal(reopened.getPageCount(), 2);
    await button("Export (10)").click();
    assert.equal(await dialog.getByLabel("Password to open the PDF").inputValue(), "");
    await button("Cancel").click();

    // Reopen the actual downloaded file with the real PDF.js worker, then inspect
    // rendered pixels independently of the app's overlay and of the source PDF.
    await page
      .locator("input[type=file]")
      .setInputFiles({ name: "finished.pdf", mimeType: "application/pdf", buffer: pdfBytes });
    await page.getByText("finished.pdf", { exact: true }).waitFor();
    assert.equal(await boxes.count(), 0);
    const pixels = await page.locator(".page-img").evaluateAll(async (images, regions) => {
      const canvases = await Promise.all(
        images.map(async (image) => {
          await image.decode();
          const canvas = document.createElement("canvas");
          canvas.width = image.naturalWidth;
          canvas.height = image.naturalHeight;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          ctx.drawImage(image, 0, 0);
          return ctx;
        }),
      );
      return regions.map(({ pageIdx, x, y, w, h }) => {
        const ctx = canvases[pageIdx];
        const data = ctx.getImageData(x + 2, y + 2, w - 4, h - 4).data;
        return Array.from(data).every((v, i) => (i % 4 === 3 ? v === 255 : v < 8));
      });
    }, receipt.regions);
    assert.equal(pixels.length, 10);
    assert.ok(pixels.every(Boolean), "All masked regions must be black in the downloaded copy");
    await shot("reopened");
    await button("Close document").click();
    await button("Try the sample PDF").click();
    await button("Detect details").waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await checkWidth();
    await shot("mobile-editor");
    await page.setViewportSize({ width: 320, height: 640 });
    await checkWidth();
    await page.setViewportSize({ width: 390, height: 844 });
    await button("Detect details").click();
    await checkWidth();
    await shot("mobile-review");
    await button("Cancel").click();
    assert.deepEqual(external, []);
    assert.deepEqual(errors, []);
    assert.ok(requests.every(([method]) => method === "GET"));
    console.log(
      "PASS local PDF workflow, keyboard, touch layout, export, 10 pixel masks, receipt, password and zero external requests.",
    );
  } catch (error) {
    await shot("failure");
    console.error("Page errors:", errors.slice(0, 4), "External requests:", external);
    console.error((await page.locator("body").innerText()).slice(-520));
    throw error;
  }
} finally {
  await browser?.close();
  await server.close();
}
