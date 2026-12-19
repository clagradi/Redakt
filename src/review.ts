import type { PageData, RedactionBox } from "../redakt-types";
import type { TextMatch } from "./search";
import { covers, newRegions, sameLine, wordToBox } from "./regions";

export interface Suggestion extends TextMatch {
  category: string;
  context: string;
}

function isCard(digits: string): boolean {
  if (!/^\d{13,19}$/.test(digits) || /^(\d)\1+$/.test(digits)) return false;
  let sum = 0;
  for (let i = 1; i <= digits.length; i++) {
    const digit = Number(digits[digits.length - i]) * (i % 2 ? 1 : 2);
    sum += digit > 9 ? digit - 9 : digit;
  }
  return sum % 10 === 0;
}

const month = /^(january|february|march|april|may|june|july|august|september|october|november|december)$/i;
const nameWord = /^\p{Lu}[\p{Ll}\p{M}]+(?:[-'’]\p{Lu}?[\p{Ll}\p{M}]+)*$/u;
const label = /^(passport|badge|plate|flight|code|account|reference|id|contact)$/i;

function classify(token: string): string | undefined {
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(token)) return "Email addresses";
  if (/^https?:\/\/\S+$/i.test(token)) return "Web addresses";
  if (/^[A-Z]{6}\d{2}[A-Z]\d{2}[A-Z]\d{3}[A-Z]$/i.test(token) || /^\d{3}-\d{2}-\d{4}$/.test(token))
    return "Personal IDs";
  if (/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$|^\d{4}-\d{2}-\d{2}$|^\d{1,2}:\d{2}$/.test(token))
    return "Dates and times";
  if (
    (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(token) && token.split(".").every((n) => Number(n) <= 255)) ||
    /^(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}$/i.test(token)
  )
    return "Network addresses";
  if (
    /^(?:usd|eur|gbp|chf|\$|€|£)?\d{1,3}(?:[,.]\d{3})+(?:[.,]\d{2})?$/i.test(token) ||
    /^[$€£]\d+(?:[.,]\d{2})?$/.test(token)
  )
    return "Amounts";
  if (/^[A-Z]{1,14}-?\d{2,}(?:-[A-Z0-9]+)*$/i.test(token)) return "Reference numbers";
  return undefined;
}

function identify(words: string[], previous: string): [string, number] | undefined {
  const [first, second = "", third = ""] = words;
  if (/^(address|indirizzo|residenza)$/i.test(previous) && words.length >= 2) {
    return ["Postal addresses", words.length];
  }
  const single = classify(first);
  if (single && single !== "Reference numbers") return [single, 1];

  if (/^[a-z]{2}\d{2}[a-z0-9]*$/i.test(first)) {
    let count = 1;
    let length = first.length;
    if (length === 4) {
      while (
        count < words.length &&
        /^[A-Z0-9]{1,4}$/.test(words[count]) &&
        length + words[count].length <= 34
      ) {
        const part = words[count++];
        length += part.length;
        if (part.length < 4) break;
      }
    }
    if (length >= 15 && length <= 34) return ["Bank accounts", count];
  }

  if (/^\d{1,2}$/.test(first) && month.test(second))
    return ["Dates and times", /^\d{4}$/.test(third) ? 3 : 2];
  if (month.test(first) && /^\d{1,2}$/.test(second))
    return ["Dates and times", /^\d{4}$/.test(third) ? 3 : 2];

  if (/^\+?\(?\d[\d().-]*$/.test(first)) {
    const pieces: string[] = [];
    for (const word of words) {
      if (!/^\+?\(?\d[\d().-]*$/.test(word) || (pieces.length && word.startsWith("+"))) break;
      pieces.push(word);
    }
    for (let n = pieces.length; n > 0; n--) {
      const digits = pieces.slice(0, n).join("").replace(/[^\d]/g, "");
      if (isCard(digits) && !first.startsWith("+")) return ["Payment cards", n];
      if (
        digits.length >= 7 &&
        digits.length <= 15 &&
        (n === 1 ||
          first.startsWith("+") ||
          first.startsWith("(") ||
          /^(phone|tel|mobile|fax)$/i.test(previous) ||
          (/^\d{2,4}$/.test(first) && n >= 3))
      ) {
        return ["Phone numbers", n];
      }
    }
  }
  if (single) return [single, 1];
  if (label.test(previous) && /\d/.test(first)) return ["Reference numbers", 1];
  if (
    nameWord.test(first) &&
    nameWord.test(second) &&
    !month.test(second) &&
    !/^(?:Studio|Ltd|Inc|LLC|Group|Company|Office|House|Hotel|Street|Road|Park|Lane)$/i.test(second) &&
    !/^(?:Dear|Hello|Best|Name|Email|From|Date|Phone|To|Subject|Use|Address|Please)$/i.test(first)
  ) {
    return ["Possible names", nameWord.test(third) && !classify(third) ? 3 : 2];
  }
  return undefined;
}

/** Limit each lookahead to a single nearby line. Never join columns or pages. */
export function detectSuggestions(pages: PageData[], existing: RedactionBox[] = []): Suggestion[] {
  const suggestions: Suggestion[] = [];
  pages.forEach(({ textItems: items }, pageIdx) => {
    const tokens = items.map((item) =>
      item.text
        .normalize("NFKC")
        .trim()
        .replace(/^[<"'“‘\[]+|[>\],;:!?"'”’.]+$/gu, ""),
    );
    const prior = existing.filter((box) => box.pageIdx === pageIdx);
    // A second pass must not expose words already marked in a neighbouring result.
    const preview = (index: number) => {
      const item = items[index];
      const hidden = prior.some(
        (box) =>
          box.x < item.x + item.w &&
          box.y < item.y + item.h &&
          box.x + box.w > item.x &&
          box.y + box.h > item.y,
      );
      return hidden ? "████" : tokens[index];
    };
    for (let start = 0; start < items.length; start++) {
      if (!tokens[start]) continue;
      const words = [tokens[start]];
      for (let next = start + 1; next < Math.min(items.length, start + 9); next++) {
        if (!sameLine(items[next - 1], items[next])) break;
        words.push(tokens[next]);
      }
      const prev = start && sameLine(items[start - 1], items[start]) ? tokens[start - 1] : "";
      const result = identify(words, prev);
      if (!result) continue;
      const [category, size] = result;
      const matched = items.slice(start, start + size);
      const boxes = matched
        .map((item) => wordToBox(pageIdx, item))
        .filter((box) => !prior.some((b) => covers(b, box)));
      if (boxes.length) {
        const before = [];
        for (let j = start - 1; j >= 0 && start - j <= 3 && sameLine(items[j], items[j + 1]); j--) {
          before.unshift(preview(j));
        }
        const text = matched.map((_, offset) => preview(start + offset)).join(" ");
        const context = [
          ...before,
          "…",
          ...words.slice(size, size + 3).map((_, offset) => preview(start + size + offset)),
        ].join(" ");
        suggestions.push({
          pageIdx,
          first: start,
          category,
          boxes,
          text,
          context: context === "…" ? "" : context,
        });
      }
      start += size - 1;
    }
  });
  return suggestions;
}

export function detectSensitiveRedactionBoxes(pages: PageData[]): RedactionBox[] {
  return newRegions(
    [],
    detectSuggestions(pages).flatMap((hit) => hit.boxes),
  );
}
