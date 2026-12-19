/** A fictional, searchable two-page document for trying every redaction tool. */
export async function generateSampleDocument(): Promise<File> {
  const { PDF, rgb } = await import("@libpdf/core");
  const pdf = PDF.create();
  pdf.setTitle("Fieldwork Studio — demonstration document");
  const ink = rgb(0.12, 0.18, 0.23);
  const accent = rgb(0.81, 0.26, 0.18);
  const muted = rgb(0.42, 0.46, 0.48);
  for (let index = 0; index < 2; index++) {
    const page = pdf.addPage({ size: "a4" });
    const text = (value: string, y: number, size = 11, bold = false) =>
      page.drawText(value, { x: 48, y, size, font: bold ? "Helvetica-Bold" : "Helvetica", color: ink });
    page.drawText("Fieldwork Studio", { x: 48, y: 783, size: 15, font: "Helvetica-Bold", color: ink });
    page.drawText("Demonstration document", { x: 378, y: 785, size: 9, color: muted });
    page.drawRectangle({ x: 48, y: 757, width: 499, height: 2, color: accent });
    text(index === 0 ? "Collaborator record" : "Project correspondence", 700, 29, true);
    text(index === 0 ? "Maya Chen / Studio operations" : "Harbour House / Planning review", 672, 12);
    if (index === 0) {
      text("Contact details", 611, 13, true);
      text("Name: Maya Chen", 578);
      text("Email: maya.chen@example.com", 551);
      text("Phone: +44 7700 900123", 524);
      text("Address: 14 Example Lane, London, SW1A 1AA", 497);
      text("Payment instructions", 433, 13, true);
      text("Account holder: Maya Chen", 400);
      text("IBAN: GB82 WEST 1234 5698 7654 32", 373);
      text("Reference: FIELDWORK-2026-014", 346);
      text("Review before sharing", 270, 13, true);
      text("Remove personal contact and payment details before sending this record.", 239);
      text("Use Find to locate Maya Chen on both pages.", 211);
    } else {
      text("To: Maya Chen <maya.chen@example.com>", 610);
      text("From: Alex Morgan <alex.morgan@example.com>", 583);
      text("Date: 19 December 2026", 556);
      text("Subject: Harbour House planning review", 529);
      text("Hello Maya,", 466);
      text("Please find the updated project notes for the planning review.", 435);
      text("The next meeting will take place at our studio on 12 January 2027.", 408);
      text("For scheduling, contact Maya Chen at maya.chen@example.com.", 381);
      text("Please use reference FIELDWORK-2026-014 in all correspondence.", 354);
      text("Best wishes,", 299);
      text("Alex Morgan", 272, 11, true);
      text("Fieldwork Studio", 246);
    }
    page.drawRectangle({ x: 48, y: 103, width: 499, height: 0.6, color: rgb(0.82, 0.83, 0.83) });
    page.drawText("Fictional details. For testing redaction tools only.", {
      x: 48,
      y: 81,
      size: 9,
      color: muted,
    });
    page.drawText(`${index + 1} / 2`, { x: 518, y: 81, size: 9, color: muted });
  }
  return new File([new Uint8Array(await pdf.save())], "Fieldwork_Studio_sample.pdf", {
    type: "application/pdf",
  });
}
