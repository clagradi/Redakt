import { Component, type ReactNode } from "react";

type Props = { children: ReactNode };
type State = { error: Error | null };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="fatal" role="alert">
        <h1>The editor stopped.</h1>
        <p>
          Reload to open a fresh copy. You’ll lose any marks you haven’t exported. Your original PDF is
          unchanged.
        </p>
        <button className="btn btn-red" onClick={() => window.location.reload()}>
          Reload Redakt
        </button>
      </main>
    );
  }
}
