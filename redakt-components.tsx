import type { EditorMode, ToastMessage } from "./redakt-types";
import { TOOL_MODE_CONFIG, TOOL_MODES, ZOOM } from "./redakt-constants";

export { PageView, Sidebar } from "./src/DocumentPage";
export { ExportModal } from "./src/ExportDialog";
export { HelpModal, AccountModal, PaywallModal } from "./src/AccountDialogs";
export { LandingPage } from "./src/LandingPage";

export function Toast({ toast }: { toast: ToastMessage | null }) {
  return (
    toast && (
      <div role={toast.tone === "error" ? "alert" : "status"} className={"toast toast-" + toast.tone}>
        {toast.text}
      </div>
    )
  );
}

export function Header({
  documentName,
  accountLabel,
  allowanceLabel,
  onHelpClick,
  onAccountClick,
  onCloseDocument,
}: {
  documentName: string;
  accountLabel: string;
  allowanceLabel: string;
  onHelpClick: () => void;
  onAccountClick: () => void;
  onCloseDocument: () => void;
}) {
  return (
    <header className="header">
      <div className="brand">
        <svg width="32" height="32" viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">
          <path d="M1 3h30v7H1zm0 10h21v6H1zm0 9h28v7H1z" />
          <path fill="var(--accent)" d="M25 13h6v6h-6z" />
        </svg>
        Redakt
      </div>
      {documentName && (
        <div className="doc-name">
          <span title={documentName}>{documentName}.pdf</span>
          <button
            className="icon-btn"
            onClick={onCloseDocument}
            title="Close document"
            aria-label="Close document"
          >
            ×
          </button>
        </div>
      )}
      <div className="header-right">
        {documentName && (
          <button className="btn btn-ghost shortcuts" onClick={onHelpClick}>
            Shortcuts
          </button>
        )}
        <button
          className="btn account"
          aria-label={accountLabel.includes("@") ? "Account" : accountLabel}
          title={allowanceLabel}
          onClick={onAccountClick}
        >
          <svg
            width="17"
            height="17"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            viewBox="0 0 20 20"
            aria-hidden="true"
          >
            <circle cx="10" cy="6" r="3.6" />
            <path d="M3 18c0-7.5 14-7.5 14 0" />
          </svg>
          <span>{accountLabel.includes("@") ? "Account" : accountLabel}</span>
        </button>
      </div>
    </header>
  );
}

interface ToolbarProps {
  mode: EditorMode;
  zoomPercent: number;
  searchOpen: boolean;
  markCount: number;
  canUndo: boolean;
  canRedo: boolean;
  onPickFile: () => void;
  onSetMode: (m: EditorMode) => void;
  onUndo: () => void;
  onRedo: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onToggleSearch: () => void;
  onAutoRedact: () => void;
  onExport: () => void;
  onClearAll: () => void;
}

const symbols = {
  smart: "M5 5h14M5 9h9M5 13h14M5 17h7",
  rect: "M3 5h18v14H3z",
  erase: "m4 15 10-11 7 6-9 10H9zM8 11l7 6M12 20h9",
  find: "M16.8 16.8 22 22M18 10.5A7.5 7.5 0 1 1 3 10.5a7.5 7.5 0 0 1 15 0Z",
  back: "M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6v2",
  forward: "m15 5 6 6-6 6m6-6H10a6 6 0 0 0-6 6v2",
  export: "M12 2v13m-5-5 5 5 5-5M4 15v6h16v-6",
  clear: "M4 6h16M9 6V3h6v3m-9 0 1 15h10l1-15m-8 4v7m4-7v7",
  scan: "M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M6 12h12",
};

function Icon({ name }: { name: keyof typeof symbols }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={symbols[name]} />
    </svg>
  );
}

export function Toolbar(p: ToolbarProps) {
  return (
    <div className="toolbar">
      <div className="toolbar-tools">
        <button className="btn btn-ghost new-file" onClick={p.onPickFile}>
          Open PDF
        </button>
        <span className="sep" />
        {TOOL_MODES.map((tool) => (
          <button
            key={tool}
            className="btn btn-ghost"
            aria-pressed={p.mode === tool}
            title={TOOL_MODE_CONFIG[tool].shortcut}
            onClick={() => p.onSetMode(tool === p.mode ? "view" : tool)}
          >
            <Icon name={tool} />
            {TOOL_MODE_CONFIG[tool].buttonLabel}
          </button>
        ))}
        <button className="btn btn-ghost" aria-pressed={p.searchOpen} onClick={p.onToggleSearch} title="/">
          <Icon name="find" />
          Find
        </button>
        <span className="sep" />
        <button className="icon-btn" onClick={p.onUndo} disabled={!p.canUndo} aria-label="Undo" title="Undo">
          <Icon name="back" />
        </button>
        <button className="icon-btn" onClick={p.onRedo} disabled={!p.canRedo} aria-label="Redo" title="Redo">
          <Icon name="forward" />
        </button>
        <button
          className="icon-btn"
          onClick={p.onClearAll}
          disabled={!p.markCount}
          aria-label="Clear all marks"
          title="Clear all marks"
        >
          <Icon name="clear" />
        </button>
      </div>
      <div className="toolbar-actions">
        <div className="zoom-group">
          <button
            className="icon-btn"
            onClick={p.onZoomOut}
            disabled={p.zoomPercent <= ZOOM.MIN * 100}
            aria-label="Zoom out"
          >
            −
          </button>
          <span>{p.zoomPercent}%</span>
          <button
            className="icon-btn"
            onClick={p.onZoomIn}
            disabled={p.zoomPercent >= ZOOM.MAX * 100}
            aria-label="Zoom in"
          >
            +
          </button>
        </div>
        <button className="btn btn-outline" onClick={p.onAutoRedact}>
          <Icon name="scan" />
          Detect details
        </button>
        <button className="btn btn-red" onClick={p.onExport} disabled={!p.markCount}>
          <Icon name="export" />
          Export{p.markCount > 0 ? " (" + p.markCount + ")" : ""}
        </button>
      </div>
    </div>
  );
}

export function SearchBar({
  value,
  onChange,
  onSubmit,
  onClose,
  wholeWord,
  onToggleWholeWord,
  count,
  onNext,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onClose: () => void;
  wholeWord: boolean;
  onToggleWholeWord: () => void;
  count: number;
  onNext: () => void;
}) {
  return (
    <div className="search-bar">
      <input
        className="field-input"
        placeholder="Find a name, phrase or number"
        aria-label="Find text"
        value={value}
        autoComplete="off"
        autoFocus
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") onNext();
          if (e.key === "Escape") onClose();
        }}
      />
      <label>
        <input type="checkbox" checked={wholeWord} onChange={onToggleWholeWord} />
        Whole words
      </label>
      <span role="status">{value.trim() ? count + (count === 1 ? " match" : " matches") : ""}</span>
      <button className="btn btn-ghost" disabled={!count} onClick={onNext}>
        Next
      </button>
      <button className="btn btn-outline" disabled={!count} onClick={onSubmit}>
        Redact all
      </button>
      <button className="icon-btn" onClick={onClose} aria-label="Close search">
        ×
      </button>
    </div>
  );
}
