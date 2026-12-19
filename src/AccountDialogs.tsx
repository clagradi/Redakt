import { useState, type FormEvent, type ChangeEvent } from "react";
import { BILLING, SHORTCUTS } from "../redakt-constants";
import type { AccountState } from "../redakt-types";
import { Modal } from "./Modal";

function useAccountAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(action: () => void | Promise<void>) {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      await action();
    } catch (reason) {
      setError(
        reason instanceof Error && reason.name === "Error"
          ? reason.message
          : "We couldn’t complete that request. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return { busy, run, error };
}

export interface AccountModalProps {
  account: AccountState | null;
  backend: boolean;
  onClose: () => void;
  onRequestSignIn: (email: string) => Promise<boolean> | boolean;
  onSignOut: () => Promise<void>;
  onUpgrade: () => void;
  onManageBilling: () => Promise<void>;
}

export const AccountModal = ({
  account,
  backend,
  onClose,
  onRequestSignIn,
  onSignOut,
  onUpgrade,
  onManageBilling,
}: AccountModalProps) => {
  const [email, setEmail] = useState(account?.email ?? "");
  const { busy, run, error } = useAccountAction();
  const [sent, setSent] = useState(false);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void run(async () => {
      if (await onRequestSignIn(email)) setSent(true);
    });
  };

  return (
    <Modal title="Account" onClose={onClose}>
      {error && (
        <p className="scan-note" role="alert">
          {error}
        </p>
      )}
      {account ? (
        <div className="account-box">
          <div className="account-email">{account.email}</div>
          <div className="account-plan">{account.plan === "annual" ? "Annual Pass" : "Free account"}</div>
          <div className="account-actions">
            {account.plan === "annual" ? (
              <button className="btn btn-red" onClick={() => void run(onManageBilling)} disabled={busy}>
                Manage billing
              </button>
            ) : (
              <button className="btn btn-red" onClick={onUpgrade}>
                Upgrade for {BILLING.annualPrice}
              </button>
            )}
            <button className="btn btn-ghost" onClick={() => void run(onSignOut)} disabled={busy}>
              Sign out
            </button>
          </div>
        </div>
      ) : sent ? (
        <div className="account-box">
          <div className="account-email">Check your inbox</div>
          <div className="account-note">
            We just sent a sign-in link to <strong>{email}</strong>. Open it in this browser, then return to
            this tab to keep working on your document.
          </div>
          <button className="btn btn-ghost" onClick={() => setSent(false)}>
            Use a different email
          </button>
        </div>
      ) : (
        <form className="account-form" onSubmit={submit}>
          <label className="field-label" htmlFor="account-email">
            Email
          </label>
          <input
            className="field-input"
            id="account-email"
            type="email"
            inputMode="email"
            value={email}
            placeholder="you@example.com"
            onChange={(e: ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)}
            autoFocus
            required
          />
          <button className="btn btn-red full-width" type="submit" disabled={busy}>
            {busy ? "Please wait…" : backend ? "Send sign-in link" : "Continue locally"}
          </button>
          <div className="account-note">
            {backend
              ? "Check your inbox for a sign-in link. Return here to finish editing."
              : "Local demo. This email stays on this device. No message will be sent."}{" "}
            Free accounts get {BILLING.freeMonthlyExports} exports per month.
          </div>
        </form>
      )}
    </Modal>
  );
};

export interface PaywallModalProps {
  account: AccountState | null;
  checkoutConfigured: boolean;
  onClose: () => void;
  onOpenAccount: () => void;
  onCheckout: () => Promise<void>;
}

export const PaywallModal = ({
  account,
  checkoutConfigured,
  onClose,
  onOpenAccount,
  onCheckout,
}: PaywallModalProps) => {
  const { busy, run, error } = useAccountAction();
  return (
    <Modal title="Unlimited exports" onClose={onClose}>
      <div className="paywall">
        {error && (
          <p className="scan-note" role="alert">
            {error}
          </p>
        )}
        <div className="paywall-price">{BILLING.annualPrice}</div>
        <div className="paywall-copy">
          Annual pass unlocks unlimited PDF exports. Free accounts include {BILLING.freeMonthlyExports}{" "}
          exports per month.
        </div>

        {!account ? (
          <button className="btn btn-red full-width" onClick={onOpenAccount}>
            Sign in first
          </button>
        ) : (
          <>
            <button
              className="btn btn-red full-width"
              onClick={() => void run(onCheckout)}
              disabled={busy || !checkoutConfigured}
            >
              {busy
                ? "Opening checkout…"
                : checkoutConfigured
                  ? "Continue to checkout"
                  : "Checkout unavailable"}
            </button>
            {!checkoutConfigured && (
              <div className="paywall-note">Paid checkout is unavailable in this preview.</div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
};

export const HelpModal = ({ onClose }: { onClose: () => void }) => (
  <Modal title="Keyboard shortcuts" onClose={onClose}>
    <div className="help-grid">
      {SHORTCUTS.map(([label, key]) => (
        <div className="help-row" key={label}>
          <span className="help-label">{label}</span>
          <span className="kbd">{key}</span>
        </div>
      ))}
    </div>
  </Modal>
);
