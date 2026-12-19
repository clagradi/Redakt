import type { RedactionBox, TextItem } from "../redakt-types";
import { WORD_PADDING } from "../redakt-constants";

export function wordToBox(pageIdx: number, item: TextItem): RedactionBox {
  return {
    pageIdx,
    x: item.x - WORD_PADDING,
    y: item.y - WORD_PADDING,
    w: item.w + 2 * WORD_PADDING,
    h: item.h + 2 * WORD_PADDING,
  };
}

export function sameLine(a: TextItem, b: TextItem): boolean {
  if (a.lineId !== undefined && b.lineId !== undefined && a.lineId !== b.lineId) return false;
  const centreGap = Math.abs(a.y + a.h / 2 - (b.y + b.h / 2));
  const gap = b.x - a.x - a.w;
  return centreGap <= Math.max(a.h, b.h) * 0.6 && gap < 2.5 * Math.max(a.h, b.h) && b.x >= a.x;
}

/** Partial overlaps must never suppress a wider suggestion. */
export function covers(outer: RedactionBox, inner: RedactionBox): boolean {
  return (
    outer.pageIdx === inner.pageIdx &&
    outer.x <= inner.x &&
    outer.y <= inner.y &&
    outer.x + outer.w >= inner.x + inner.w &&
    outer.y + outer.h >= inner.y + inner.h
  );
}

export function newRegions(existing: RedactionBox[], candidates: RedactionBox[]): RedactionBox[] {
  const pages = new Map<number, RedactionBox[]>();
  for (const box of existing) {
    if (!pages.has(box.pageIdx)) pages.set(box.pageIdx, []);
    pages.get(box.pageIdx)!.push(box);
  }
  const seen = new Set<string>();
  return candidates.filter((box) => {
    const key = [box.pageIdx, box.x, box.y, box.w, box.h].join("/");
    if (seen.has(key) || pages.get(box.pageIdx)?.some((previous) => covers(previous, box))) return false;
    seen.add(key);
    return true;
  });
}
