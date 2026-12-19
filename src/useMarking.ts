import { useCallback, useRef, useState, type PointerEvent, type MutableRefObject } from "react";
import { clientToCanvas, findWordIndexAt, smartSelectionToBoxes, toSmartSelectionKey } from "../redakt-utils";
import { MIN_DRAW_SIZE } from "../redakt-constants";
import type { EditorMode, PageData, Point2D, RedactionBox, SmartSelectionKey } from "../redakt-types";
import { newRegions, sameLine } from "./regions";

type Drag = {
  id: number;
  pageIdx: number;
  start: Point2D;
  words: Set<SmartSelectionKey>;
  erased: Set<number>;
  lastWord: number;
};

function rectangle(start: Point2D, end: Point2D, pageIdx: number): RedactionBox {
  return {
    pageIdx,
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    w: Math.abs(end.x - start.x),
    h: Math.abs(end.y - start.y),
  };
}

export function useMarking(
  pages: PageData[],
  refs: MutableRefObject<(HTMLDivElement | null)[]>,
  mode: EditorMode,
  boxes: RedactionBox[],
  commit: (next: RedactionBox[]) => void,
) {
  const drag = useRef<Drag | null>(null);
  const [drawing, setDrawing] = useState<RedactionBox | null>(null);
  const [smartSelection, setSelection] = useState(new Set<SmartSelectionKey>());
  const [pendingEraseIndexes, setErasing] = useState(new Set<number>());
  const [eraseHoverIdx, setHover] = useState<number | null>(null);

  const cancel = useCallback(() => {
    drag.current = null;
    setDrawing(null);
    setSelection(new Set());
    setErasing(new Set());
    setHover(null);
  }, []);

  function position(e: PointerEvent, pageIdx: number) {
    return clientToCanvas(e.clientX, e.clientY, refs.current[pageIdx]!, pages[pageIdx]);
  }

  function hitAt(point: Point2D, pageIdx: number) {
    for (let i = boxes.length - 1; i >= 0; i--) {
      const box = boxes[i];
      if (
        pageIdx === box.pageIdx &&
        point.x >= box.x &&
        point.x <= box.x + box.w &&
        point.y >= box.y &&
        point.y <= box.y + box.h
      )
        return i;
    }
    return null;
  }

  function move(e: PointerEvent) {
    const current = drag.current;
    if (!current) {
      if (mode === "erase" && e.isPrimary) {
        const pageIdx = refs.current.findIndex((el) => el?.contains(e.currentTarget));
        setHover(pageIdx < 0 ? null : hitAt(position(e, pageIdx), pageIdx));
      }
      return;
    }
    if (current.id !== e.pointerId) return;
    const { pageIdx, start, erased, words, lastWord } = current;
    const point = position(e, pageIdx);
    if (mode === "rect") {
      setDrawing(rectangle(start, point, pageIdx));
    } else if (mode === "erase") {
      const hit = hitAt(point, pageIdx);
      if (hit !== null && !erased.has(hit)) {
        erased.add(hit);
        setErasing(new Set(erased));
      }
    } else if (mode === "smart") {
      const items = pages[pageIdx].textItems;
      const word = findWordIndexAt(point, items);
      if (word < 0 || lastWord === word) return;
      words.add(toSmartSelectionKey(pageIdx, word));
      // Fast pointer motion can skip words between two samples on the same line.
      if (lastWord !== -1) {
        const from = Math.min(lastWord, word);
        const to = Math.max(lastWord, word);
        let contiguous = true;
        for (let i = from; i < to; i++) {
          if (!sameLine(items[i], items[i + 1])) {
            contiguous = false;
            break;
          }
        }
        if (contiguous) for (let i = from + 1; i < to; i++) words.add(toSmartSelectionKey(pageIdx, i));
      }
      current.lastWord = word;
      setSelection(new Set(words));
    }
  }

  function start(e: PointerEvent, pageIdx: number) {
    if (!e.isPrimary || e.button !== 0 || mode === "view" || drag.current || !refs.current[pageIdx]) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      id: e.pointerId,
      pageIdx,
      start: position(e, pageIdx),
      words: new Set(),
      erased: new Set(),
      lastWord: -1,
    };
    move(e);
  }

  function end(e: PointerEvent) {
    const current = drag.current;
    if (!current || e.pointerId !== current.id) return;
    move(e);
    const { pageIdx, start, words, erased } = current;
    if (mode === "rect") {
      const box = rectangle(start, position(e, pageIdx), pageIdx);
      if (box.w >= MIN_DRAW_SIZE && box.h >= MIN_DRAW_SIZE) commit([...boxes, box]);
    } else if (mode === "smart" && words.size) {
      const fresh = newRegions(boxes, smartSelectionToBoxes(pages, words));
      if (fresh.length) commit([...boxes, ...fresh]);
    } else if (mode === "erase" && erased.size) {
      commit(boxes.filter((_, i) => !erased.has(i)));
    }
    cancel();
  }

  return {
    drawing,
    smartSelection,
    pendingEraseIndexes,
    eraseHoverIdx,
    onPointerDown: start,
    onPointerMove: move,
    onPointerUp: end,
    onCancel: cancel,
  };
}
