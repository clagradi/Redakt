import { useCallback, useEffect, useRef, useState, type MutableRefObject, type RefObject } from "react";

import { TOAST_MS } from "./redakt-constants";
import type { ToastMessage } from "./redakt-types";

export function useHistory<T>(initial: T) {
  type Snapshot = { items: T[]; index: number };
  const [snap, setSnap] = useState<Snapshot>({ items: [initial], index: 0 });

  const MAX_HISTORY = 100;
  const set = useCallback((next: T) => {
    setSnap(({ items, index }: Snapshot) => {
      const trimmed = [...items.slice(0, index + 1), next];
      if (trimmed.length <= MAX_HISTORY) {
        return { items: trimmed, index: index + 1 };
      }
      const drop = trimmed.length - MAX_HISTORY;
      return { items: trimmed.slice(drop), index: index + 1 - drop };
    });
  }, []);

  const undo = useCallback(() => {
    setSnap((s: Snapshot) => (s.index > 0 ? { ...s, index: s.index - 1 } : s));
  }, []);

  const redo = useCallback(() => {
    setSnap((s: Snapshot) => (s.index < s.items.length - 1 ? { ...s, index: s.index + 1 } : s));
  }, []);

  const reset = useCallback((next: T) => {
    setSnap({ items: [next], index: 0 });
  }, []);

  return {
    state: snap.items[snap.index],
    set,
    undo,
    redo,
    reset,
    canUndo: snap.index > 0,
    canRedo: snap.index < snap.items.length - 1,
  };
}

export type ShortcutHandler = (e: KeyboardEvent) => void;

export function useKeyboardShortcuts(handler: ShortcutHandler) {
  const ref = useRef(handler);
  ref.current = handler;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.isContentEditable || target?.tagName === "SELECT") return;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (!e.defaultPrevented && !document.querySelector("dialog[open]")) ref.current(e);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

export function useScrollSpy(
  scrollEl: RefObject<HTMLElement | null>,
  itemRefs: MutableRefObject<(HTMLElement | null)[]>,
  count: number,
): number {
  const [active, setActive] = useState(0);
  useEffect(() => {
    const el = scrollEl.current;
    if (!el) return;
    const handler = () => {
      let best = 0;
      let bestHeight = 0;
      const frame = el.getBoundingClientRect();
      itemRefs.current.forEach((ref: HTMLElement | null, i: number) => {
        if (!ref) return;
        const rect = ref.getBoundingClientRect();
        const height = Math.min(rect.bottom, frame.bottom) - Math.max(rect.top, frame.top);
        if (height > bestHeight) {
          bestHeight = height;
          best = i;
        }
      });
      setActive(best);
    };
    handler();
    const resize = new ResizeObserver(handler);
    resize.observe(el);
    el.addEventListener("scroll", handler, { passive: true });
    return () => {
      resize.disconnect();
      el.removeEventListener("scroll", handler);
    };
  }, [scrollEl, itemRefs, count]);
  return active;
}

export function useToast() {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const show = useCallback(
    (text: string, tone: ToastMessage["tone"] = "info") => setToast({ text, tone }),
    [],
  );
  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), toast.tone === "error" ? 6000 : TOAST_MS);
    return () => window.clearTimeout(timeout);
  }, [toast]);
  const clear = useCallback(() => setToast(null), []);
  return { toast, show, clear };
}
