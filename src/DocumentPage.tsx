import type { PointerEvent } from "react";
import type { EditorMode, PageData, RedactionBox, SmartSelectionKey } from "../redakt-types";
import { boxToPercentStyle, toSmartSelectionKey, wordToBox } from "../redakt-utils";

interface PageProps {
  page: PageData;
  pageIdx: number;
  pageCount: number;
  zoom: number;
  mode: EditorMode;
  boxes: RedactionBox[];
  matches: RedactionBox[];
  drawing: RedactionBox | null;
  smartSelection: ReadonlySet<SmartSelectionKey>;
  pendingEraseIndexes: ReadonlySet<number>;
  eraseHoverIdx: number | null;
  onPointerDown: (event: PointerEvent, index: number) => void;
  onPointerMove: (event: PointerEvent) => void;
  onPointerUp: (event: PointerEvent) => void;
  onCancel: () => void;
  containerRef: (el: HTMLDivElement | null) => void;
  redactionCount: number;
}

export function PageView(p: PageProps) {
  return (
    <section className="page-outer" aria-label={"Page " + (p.pageIdx + 1)}>
      <div
        className="page-wrap"
        ref={p.containerRef}
        style={{ width: "min(" + p.zoom * 100 + "%, " + p.zoom * 820 + "px)" }}
      >
        <img className="page-img" src={p.page.dataUrl} alt={"Page " + (p.pageIdx + 1)} draggable={false} />
        {p.matches.map(
          (box, i) =>
            box.pageIdx === p.pageIdx && (
              <div className="find-highlight" key={"match" + i} style={boxToPercentStyle(box, p.page)} />
            ),
        )}
        {p.boxes.map((box, index) => {
          if (box.pageIdx !== p.pageIdx) return null;
          const state = p.pendingEraseIndexes.has(index)
            ? "erase-pending"
            : p.mode === "erase" && p.eraseHoverIdx === index
              ? "erase-hover"
              : "";
          return (
            <div key={index} className={"redaction-box " + state} style={boxToPercentStyle(box, p.page)} />
          );
        })}
        {p.mode === "smart" &&
          p.smartSelection.size > 0 &&
          p.page.textItems.map(
            (item, index) =>
              p.smartSelection.has(toSmartSelectionKey(p.pageIdx, index)) && (
                <div
                  key={"word" + index}
                  className="word-highlight"
                  style={boxToPercentStyle(wordToBox(p.pageIdx, item), p.page)}
                />
              ),
          )}
        {p.drawing?.pageIdx === p.pageIdx && (
          <div className="rect-ghost" style={boxToPercentStyle(p.drawing, p.page)} />
        )}
        {p.mode !== "view" && (
          <div
            className={"overlay " + p.mode}
            onPointerDown={(event) => p.onPointerDown(event, p.pageIdx)}
            onPointerMove={p.onPointerMove}
            onPointerUp={p.onPointerUp}
            onPointerCancel={p.onCancel}
            onLostPointerCapture={(event) => {
              if (event.buttons !== 0) p.onCancel();
            }}
          />
        )}
      </div>
      <div className="page-label">
        Page {p.pageIdx + 1} of {p.pageCount} · {p.redactionCount} {p.redactionCount === 1 ? "mark" : "marks"}
        {!p.page.textItems.length && " · Image only. Use Draw."}
      </div>
    </section>
  );
}

export function Sidebar({
  pages,
  activeIndex,
  boxes,
  onJumpToPage,
}: {
  pages: PageData[];
  activeIndex: number;
  boxes: RedactionBox[];
  onJumpToPage: (index: number) => void;
}) {
  return (
    <nav className="sidebar" aria-label="Document pages">
      {pages.map((page, index) => {
        const marks = boxes.filter((box) => box.pageIdx === index);
        return (
          <button
            key={index}
            className="sidebar-page"
            aria-current={index === activeIndex ? "page" : undefined}
            aria-label={"Go to page " + (index + 1)}
            onClick={() => onJumpToPage(index)}
          >
            <span className="thumbnail">
              <img src={page.dataUrl} alt="" loading="lazy" />
              {marks.map((box, key) => (
                <span className="redaction-box" key={key} style={boxToPercentStyle(box, page)} />
              ))}
            </span>
            <span className="thumb-meta">
              Page {index + 1}
              {marks.length > 0 && <span>{marks.length}</span>}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
