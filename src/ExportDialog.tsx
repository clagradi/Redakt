import type { ExportOptions } from "../redakt-types";
import { STAMP_LABELS } from "../redakt-constants";
import { exportName } from "../redakt-services";
import { Modal } from "./Modal";

export function ExportModal({
  options,
  onChange,
  onClose,
  onExport,
  count,
  pages,
  busy,
  error,
}: {
  options: ExportOptions;
  onChange: (next: ExportOptions) => void;
  onClose: () => void;
  onExport: () => void;
  count: number;
  pages: number;
  busy: boolean;
  error: string;
}) {
  const update = (patch: Partial<ExportOptions>) => onChange({ ...options, ...patch });
  const password = options.password ?? "";
  const invalidPassword =
    password.length > 0 && (!password.trim() || new TextEncoder().encode(password).byteLength > 127);

  return (
    <Modal
      title="Export a copy"
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn btn-red" onClick={onExport} disabled={busy || invalidPassword || !count}>
            {busy ? "Creating PDF…" : "Export PDF"}
          </button>
        </>
      }
    >
      <p className="export-intro">
        {count} {count === 1 ? "mark" : "marks"} on {pages} {pages === 1 ? "page" : "pages"}. Each page
        becomes a flat image. You won’t be able to select text in the copy.
      </p>
      {error && (
        <p role="alert" className="scan-note">
          {error}
        </p>
      )}
      <fieldset disabled={busy} className="fields">
        <label className="field">
          <span>Filename</span>
          <input
            className="field-input"
            value={options.filename}
            maxLength={100}
            onChange={(event) => update({ filename: event.target.value })}
          />
          <small>{exportName(options.filename)}.pdf</small>
        </label>
        <div className="export-pair">
          <label className="field">
            <span>Stamp</span>
            <select
              className="field-input"
              value={options.stamp}
              onChange={(event) => update({ stamp: event.target.value as ExportOptions["stamp"] })}
            >
              {Object.entries(STAMP_LABELS).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Watermark</span>
            <input
              className="field-input"
              placeholder="Optional"
              value={options.watermark}
              maxLength={80}
              onChange={(event) => update({ watermark: event.target.value })}
            />
          </label>
        </div>
        <label className="field">
          <span>Password to open the PDF</span>
          <input
            className="field-input"
            type="password"
            autoComplete="new-password"
            placeholder="Optional"
            value={password}
            aria-invalid={invalidPassword}
            onChange={(event) => update({ password: event.target.value })}
          />
          <small>
            {invalidPassword
              ? "Choose a non-blank password up to 127 bytes."
              : "Keep a copy of the password. Redakt can’t recover it."}
          </small>
        </label>
        <label className="field-checkbox">
          <input
            type="checkbox"
            checked={!!options.generateReceipt}
            onChange={(event) => update({ generateReceipt: event.target.checked })}
          />
          <span>
            Download a receipt
            <small>
              A separate JSON file records the filename, marked areas, date and SHA-256 hash. It contains no
              account email or document text.
            </small>
          </span>
        </label>
      </fieldset>
    </Modal>
  );
}
