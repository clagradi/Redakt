import type { PageData, RedactionBox, TextItem } from "../redakt-types";
import { sameLine, wordToBox, newRegions } from "./regions";

export type SearchOptions = { wholeWord?: boolean; caseSensitive?: boolean };

export interface TextMatch {
  pageIdx: number;
  first: number;
  text: string;
  boxes: RedactionBox[];
}

function normalise(text: string, opts: SearchOptions): string {
  let s = text.normalize("NFKC").trim();
  if (!opts.caseSensitive) s = s.toLowerCase();
  if (opts.wholeWord) s = s.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
  return s;
}

function occurrence(pageIdx: number, items: TextItem[], first: number, size: number): TextMatch {
  const match = items.slice(first, first + size);
  return {
    pageIdx,
    first,
    text: match.map((item) => item.text).join(" "),
    boxes: match.map((item) => wordToBox(pageIdx, item)),
  };
}

/** Return whole source words, even for substring matches, so no partial glyph is left visible. */
export function findOccurrences(pages: PageData[], term: string, opts: SearchOptions = {}): TextMatch[] {
  const words = term
    .trim()
    .split(/\s+/u)
    .map((part) => normalise(part, opts));
  if (words.some((word) => !word)) return [];
  const found: TextMatch[] = [];
  pages.forEach(({ textItems: items }, pageIdx) => {
    const tokens = items.map((item) => normalise(item.text, opts));
    for (let i = 0; i + words.length <= items.length; i++) {
      const match = words.every((word, n) => {
        if (n && !sameLine(items[i + n - 1], items[i + n])) return false;
        const token = tokens[i + n];
        if (opts.wholeWord || (n > 0 && n < words.length - 1)) return token === word;
        if (words.length === 1) return token.includes(word);
        return n === 0 ? token.endsWith(word) : token.startsWith(word);
      });
      if (match) found.push(occurrence(pageIdx, items, i, words.length));
    }
  });
  return found;
}

export const matchTextAcrossPages = (
  pages: PageData[],
  term: string,
  opts: SearchOptions = {},
): RedactionBox[] => matchTermsAcrossPages(pages, [term], opts);

export function matchTermsAcrossPages(
  pages: PageData[],
  terms: string[],
  opts: SearchOptions = {},
): RedactionBox[] {
  return newRegions(
    [],
    terms.flatMap((term) => findOccurrences(pages, term, opts).flatMap((hit) => hit.boxes)),
  );
}
