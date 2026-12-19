import { useMemo, useState, type ReactNode } from "react";
import type { RedactionBox } from "../redakt-types";
import { Modal } from "./Modal";
import type { Suggestion } from "./review";
import { newRegions } from "./regions";

function CheckGroup({
  names,
  picked,
  toggle,
  children,
}: {
  names: number[];
  picked: Set<number>;
  toggle: (ids: number[], value: boolean) => void;
  children: ReactNode;
}) {
  const count = names.filter((id) => picked.has(id)).length;
  return (
    <label className="check-group">
      <input
        type="checkbox"
        checked={count === names.length}
        ref={(node) => {
          if (node) node.indeterminate = count > 0 && count < names.length;
        }}
        onChange={(event) => toggle(names, event.currentTarget.checked)}
      />
      {children}
      <small>
        {count} / {names.length}
      </small>
    </label>
  );
}

export function ReviewDialog({
  suggestions,
  onClose,
  onApply,
  imageOnly,
}: {
  suggestions: Suggestion[];
  onClose: () => void;
  onApply: (boxes: RedactionBox[]) => void;
  imageOnly: number[];
}) {
  const groups = useMemo(() => {
    const categories = new Map<string, number[]>();
    suggestions.forEach((item, index) => {
      if (!categories.has(item.category)) categories.set(item.category, []);
      categories.get(item.category)!.push(index);
    });
    return [...categories];
  }, [suggestions]);

  const all = suggestions.map((_, index) => index);
  const [picked, setPicked] = useState(() => new Set(all));
  const toggle = (ids: number[], value: boolean) =>
    setPicked((current) => {
      const next = new Set(current);
      ids.forEach((id) => (value ? next.add(id) : next.delete(id)));
      return next;
    });
  const apply = () =>
    onApply(
      newRegions(
        [],
        suggestions.flatMap((hit, id) => (picked.has(id) ? hit.boxes : [])),
      ),
    );

  return (
    <Modal
      title="Review suggestions"
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-red" onClick={apply} disabled={!picked.size}>
            Redact selected ({picked.size})
          </button>
        </>
      }
    >
      <p className="review-intro">
        Keep the items you want to hide. Check the document for details that may have been missed.
      </p>
      {imageOnly.length > 0 && (
        <p className="scan-note">Use Draw on image-only pages {imageOnly.join(", ")}.</p>
      )}
      <CheckGroup names={all} picked={picked} toggle={toggle}>
        Select all
      </CheckGroup>
      {groups.map(([category, ids]) => (
        <fieldset className="review-group" key={category} aria-label={category}>
          <CheckGroup names={ids} picked={picked} toggle={toggle}>
            {category}
          </CheckGroup>
          {ids.map((id) => (
            <label key={id} className="review-row">
              <input
                type="checkbox"
                checked={picked.has(id)}
                onChange={(e) => toggle([id], e.currentTarget.checked)}
              />
              <span dir="auto">
                {suggestions[id].text}
                {suggestions[id].context && <span className="snippet">{suggestions[id].context}</span>}
              </span>
              <small>Page {suggestions[id].pageIdx + 1}</small>
            </label>
          ))}
        </fieldset>
      ))}
    </Modal>
  );
}
