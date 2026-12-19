import "./styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import RedaktApp from "../redakt-v7";
import { ErrorBoundary } from "./ErrorBoundary";

const root = document.getElementById("root");
if (!root) {
  throw new Error("Root element not found");
}

createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
      <RedaktApp />
    </ErrorBoundary>
  </StrictMode>,
);
