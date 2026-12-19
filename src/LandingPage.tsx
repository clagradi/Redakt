import { useState } from "react";
import { BILLING } from "../redakt-constants";

interface LandingProps {
  onTrySample: () => void;
  onPickFile: () => void;
  onUpgradeClick: () => void;
  busy: boolean;
}

function SampleSheet() {
  const [covered, setCovered] = useState(true);
  return (
    <figure className="sample">
      <div className="sheet" data-covered={covered}>
        <div className="letterhead">
          <svg width="35" height="32" viewBox="0 0 35 32" fill="none" aria-hidden="true">
            <path d="M1 30V2h32L16 17v13M1 17h15L1 30Z" stroke="currentColor" strokeWidth="2.5" />
          </svg>
          <strong>Fieldwork Studio</strong>
          <span>01 / 02</span>
        </div>
        <div className="sheet-title">Collaborator record</div>
        <p>Studio operations</p>
        <dl>
          <div>
            <dt>Name</dt>
            <dd>
              <span>Maya Chen</span>
            </dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>
              <span>maya.chen@example.com</span>
            </dd>
          </div>
          <div>
            <dt>Phone</dt>
            <dd>
              <span>+44 7700 900123</span>
            </dd>
          </div>
        </dl>
        <div className="sheet-foot">
          <svg width="136" height="46" viewBox="0 0 136 46" fill="none" aria-hidden="true">
            <path
              d="M4 35Q32-16 20 24T38 16Q57-10 42 21T54 24Q68 10 57 29T71 23Q87 3 76 25T89 23C118-13 118 3 98 18C74 36 96 36 129 19M17 40L127 28"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
          <span>15 Dec 2026</span>
        </div>
      </div>
      <figcaption>
        Sample document
        <button className="link" onClick={() => setCovered((value) => !value)}>
          {covered ? "Show original" : "Show redactions"}
        </button>
      </figcaption>
    </figure>
  );
}

export function LandingPage({ onTrySample, onPickFile, onUpgradeClick, busy }: LandingProps) {
  return (
    <main className="landing">
      <div className="landing-grid">
        <section>
          <h1>Redact a PDF.</h1>
          <p>
            Hide names, contact details or entire sections before you share a copy. Your file stays in this
            browser.
          </p>
          <div className="open-actions">
            <button className="btn btn-red" onClick={onPickFile} disabled={busy}>
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                aria-hidden="true"
              >
                <path d="M3 9V5h7l3 3h7v3M4 20 2 11h20l-3 9H4Z" strokeLinejoin="round" />
              </svg>
              Open PDF
            </button>
            <span className="drop-tip">or drop a file here</span>
          </div>
          <button className="link sample-action" onClick={onTrySample} disabled={busy}>
            Try the sample PDF <span aria-hidden="true">→</span>
          </button>
        </section>
        <SampleSheet />
      </div>
      <footer className="landing-foot">
        <span>Free to edit. Sign in for {BILLING.freeMonthlyExports} free exports each month.</span>
        <button className="link" onClick={onUpgradeClick}>
          Unlimited exports for {BILLING.annualPrice}
        </button>
      </footer>
    </main>
  );
}
