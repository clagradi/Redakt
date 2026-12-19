import type { ToolMode as ToolModeType, ToolModeConfig } from "./redakt-types";

export const RENDER_SCALE = 2.0;
export const WORD_PADDING = 3;
export const MIN_DRAW_SIZE = 6;
export const TOAST_MS = 3000;

export const ZOOM = { MIN: 0.5, MAX: 2.5, STEP: 0.25 } as const;

export const BILLING = {
  freeMonthlyExports: 3,
  annualPrice: "$9/year",
} as const;

export const STAMP_LABELS = {
  none: "None",
  redacted: "REDACTED",
  classified: "CLASSIFIED",
  topSecret: "TOP SECRET",
  confidential: "CONFIDENTIAL",
} as const;

export const TOOL_MODE_CONFIG: Record<ToolModeType, ToolModeConfig> = {
  smart: {
    buttonLabel: "Select words",
    shortcut: "S",
  },
  rect: {
    buttonLabel: "Draw",
    shortcut: "R",
  },
  erase: {
    buttonLabel: "Erase",
    shortcut: "E",
  },
};

export const TOOL_MODES: ToolModeType[] = ["smart", "rect", "erase"];

export const SHORTCUTS: Array<[label: string, key: string]> = [
  ["Select words", "S"],
  ["Draw a rectangle", "R"],
  ["Erase mode", "E"],
  ["Cancel or pan", "Esc"],
  ["Find text", "/"],
  ["Help", "?"],
  ["Undo", "⌘Z"],
  ["Redo", "⌘Y"],
  ["Zoom in", "+"],
  ["Zoom out", "−"],
];
