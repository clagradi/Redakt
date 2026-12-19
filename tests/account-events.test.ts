import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { onAccountChange } from "../redakt-billing";

const auth = vi.hoisted(() => ({
  listen: vi.fn(),
  getSession: vi.fn(),
  unsubscribe: vi.fn(),
  fetchRow: vi.fn(),
}));

vi.mock("../src/supabase", () => ({
  isSupabaseConfigured: true,
  supabase: {
    auth: { onAuthStateChange: auth.listen, getSession: auth.getSession },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: auth.fetchRow }) }) }),
  },
}));

const session = { user: { id: "local-test" } };
let notify: (event: string, value: typeof session | null) => void;

beforeEach(() => {
  vi.useFakeTimers();
  auth.listen.mockImplementation((callback) => {
    notify = callback;
    return { data: { subscription: { unsubscribe: auth.unsubscribe } } };
  });
  auth.getSession.mockResolvedValue({ data: { session } });
  auth.fetchRow.mockResolvedValue({ data: { email: "reader@example.test", plan: "free" } });
});

afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});

describe("Account changes", () => {
  it("finishes the auth event before requesting the session", async () => {
    const changed = vi.fn();
    const unsubscribe = onAccountChange(changed);
    expect(notify("SIGNED_IN", session)).toBeUndefined();
    expect(auth.getSession).not.toHaveBeenCalled();
    await vi.runAllTimersAsync();
    expect(changed).toHaveBeenCalledWith(expect.objectContaining({ email: "reader@example.test" }));
    unsubscribe();
  });

  it("does not restore an outdated account after sign out", async () => {
    const changed = vi.fn();
    let finish!: (value: unknown) => void;
    auth.fetchRow.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const unsubscribe = onAccountChange(changed);
    notify("SIGNED_IN", session);
    await vi.advanceTimersByTimeAsync(1);
    expect(auth.fetchRow).toHaveBeenCalledOnce();
    notify("SIGNED_OUT", null);
    finish({ data: { email: "former@example.test", plan: "free" } });
    await vi.runAllTimersAsync();
    expect(changed.mock.calls).toEqual([[null]]);
    unsubscribe();
  });

  it("cancels the pending refresh on unmount", async () => {
    const changed = vi.fn();
    const unsubscribe = onAccountChange(changed);
    notify("TOKEN_REFRESHED", session);
    unsubscribe();
    await vi.runAllTimersAsync();
    expect(auth.getSession).not.toHaveBeenCalled();
    expect(changed).not.toHaveBeenCalled();
    expect(auth.unsubscribe).toHaveBeenCalledOnce();
  });
});
