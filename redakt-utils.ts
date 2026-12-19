import { wordToBox } from "./src/regions";
import type { CSSProperties } from "react";
import type { PageData, TextItem, Point2D, RedactionBox, SmartSelectionKey } from "./redakt-types";

export const clamp = (n: number, min: number, max: number): number => Math.max(min, Math.min(max, n));

export const round2 = (n: number): number => Math.round(n * 100) / 100;

export const clientToCanvas = (
  clientX: number,
  clientY: number,
  containerEl: HTMLElement,
  page: PageData,
): Point2D => {
  const rect = containerEl.getBoundingClientRect();
  return {
    x: clamp((clientX - rect.left) * (page.width / rect.width), 0, page.width),
    y: clamp((clientY - rect.top) * (page.height / rect.height), 0, page.height),
  };
};

export const findWordIndexAt = (point: Point2D, items: TextItem[]): number => {
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (point.x >= it.x && point.x <= it.x + it.w && point.y >= it.y && point.y <= it.y + it.h) {
      return i;
    }
  }
  return -1;
};

export { wordToBox };

export { matchTextAcrossPages, matchTermsAcrossPages, type SearchOptions } from "./src/search";

export const toSmartSelectionKey = (pageIdx: number, wordIdx: number): SmartSelectionKey =>
  `${pageIdx}:${wordIdx}`;

export const parseSmartSelectionKey = (key: SmartSelectionKey): [pageIdx: number, wordIdx: number] | null => {
  const parts = key.split(":");
  if (parts.length !== 2) return null;

  const pageIdx = Number(parts[0]);
  const wordIdx = Number(parts[1]);
  return Number.isInteger(pageIdx) && Number.isInteger(wordIdx) ? [pageIdx, wordIdx] : null;
};

export const smartSelectionToBoxes = (
  pages: PageData[],
  selection: ReadonlySet<SmartSelectionKey>,
): RedactionBox[] =>
  Array.from(selection).flatMap((key) => {
    const parsed = parseSmartSelectionKey(key);
    if (!parsed) return [];

    const [pageIdx, wordIdx] = parsed;
    const item = pages[pageIdx]?.textItems[wordIdx];
    return item ? [wordToBox(pageIdx, item)] : [];
  });

export const boxToPercentStyle = (
  box: { x: number; y: number; w: number; h: number },
  page: PageData,
): CSSProperties => ({
  left: `${(box.x / page.width) * 100}%`,
  top: `${(box.y / page.height) * 100}%`,
  width: `${(box.w / page.width) * 100}%`,
  height: `${(box.h / page.height) * 100}%`,
});

export const stripFileExt = (name: string): string => name.replace(/\.[^/.]+$/, "");
