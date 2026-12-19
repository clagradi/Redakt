import { describe, expect, it } from "vitest";
import type { PageData } from "../redakt-types";
import { findOccurrences, matchTermsAcrossPages } from "../src/search";
import { detectSuggestions } from "../src/review";
import { newRegions, wordToBox } from "../src/regions";

function page(...lines: string[]): PageData {
  return {
    dataUrl: "data:,",
    width: 1100,
    height: 1400,
    textItems: lines.flatMap((line, lineId) =>
      line.split(" ").map((text, index) => ({
        text,
        lineId,
        x: 10 + index * 75,
        y: 10 + lineId * 24,
        w: 70,
        h: 16,
      })),
    ),
  };
}

describe("Review selected details", () => {
  it.each([
    ["GB82 WEST 1234 5698 7654 32", "Bank accounts", 6],
    ["IT60 X054 2811 1010 0000 0123 456", "Bank accounts", 7],
    ["+44 7700 900123", "Phone numbers", 3],
    ["4242 4242 4242 4242", "Payment cards", 4],
    ["19 December 2026", "Dates and times", 3],
    ["<maya.chen@example.com>.", "Email addresses", 1],
    ["Élodie Rossi", "Possible names", 2],
    ["RSSMRA85M01H501Z", "Personal IDs", 1],
  ])("one suggestion selects all tokens of %s", (term, category, length) => {
    const matches = detectSuggestions([page(term)]);
    expect(matches.map((match) => match.category)).toEqual([category]);
    expect(matches[0].boxes).toHaveLength(length);
  });

  it("does not leave the street number or postal code exposed", () => {
    const matches = detectSuggestions([page("Address: 14 Example Lane, London, SW1A 1AA", "Unrelated note")]);
    expect(matches).toHaveLength(1);
    expect(matches[0].category).toBe("Postal addresses");
    expect(matches[0].boxes).toHaveLength(6);
  });

  it("does not combine an account number across lines or columns", () => {
    expect(
      detectSuggestions([page("GB82 WEST", "1234 5698 7654 32")]).some((s) => s.category === "Bank accounts"),
    ).toBe(false);
    const columns = page("Maya Chen");
    columns.textItems[1].x = 600;
    expect(detectSuggestions([columns])).toHaveLength(0);
  });

  it("keeps a wider mark after a partial overlap and discards a full duplicate", () => {
    const source = page("name@example.org");
    const box = wordToBox(0, source.textItems[0]);
    expect(detectSuggestions([source], [{ ...box, w: 12 }])).toHaveLength(1);
    expect(detectSuggestions([source], [box])).toHaveLength(0);
    expect(newRegions([box], [box, { ...box, pageIdx: 1 }, { ...box, pageIdx: 1 }])).toHaveLength(1);
  });

  it("hides marked values in both nearby context and split suggestions", () => {
    const source = page("private Maya Chen secret");
    const marks = [0, 1, 3].map((index) => wordToBox(0, source.textItems[index]));
    const hits = detectSuggestions([source], marks);
    expect(hits).toHaveLength(1);
    expect(hits[0].text).toBe("████ Chen");
    expect(hits[0].context).toBe("████ … ████");
    expect(hits[0].boxes).toEqual([wordToBox(0, source.textItems[2])]);
    const partial = detectSuggestions([source], [{ ...marks[1], w: 12 }]);
    expect(partial[0].text).toBe("████ Chen");
    expect(partial[0].boxes).toHaveLength(2);
  });

  it("does not treat invalid card groups as validated cards", () => {
    const hits = detectSuggestions([page("4242 4242 4242 4241")]);
    expect(hits.some((hit) => hit.category === "Payment cards")).toBe(false);
  });

  it("finds a repeated phrase across pages and keeps the punctuation outside whole-word matching", () => {
    const pages = [page("Maya Chen, please", "Maya Chen"), page("MAYA CHEN")];
    const found = findOccurrences(pages, " maya   chen ", { wholeWord: true });
    expect(found.map((item) => item.pageIdx)).toEqual([0, 0, 1]);
    expect(found.flatMap((item) => item.boxes)).toHaveLength(6);
    expect(matchTermsAcrossPages(pages, ["Maya", "maya chen"])).toHaveLength(6);
  });

  it("respects case, accented characters, ligatures and line breaks", () => {
    const pages = [page("Élodie", "ﬁeld")];
    expect(findOccurrences(pages, "élodie", { wholeWord: true })).toHaveLength(1);
    expect(findOccurrences(pages, "élodie", { caseSensitive: true })).toHaveLength(0);
    expect(findOccurrences(pages, "field")).toHaveLength(1);
    expect(findOccurrences(pages, "Élodie field")).toHaveLength(0);
  });
});
