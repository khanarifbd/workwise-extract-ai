import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

declare global {
  interface Window {
    __hardRefreshForModuleError?: () => void;
  }
}

// Stale chunks can happen after a deploy, but forcing a browser refresh can
// interrupt photo uploads/sign-offs. Log the problem and let the route-level
// error boundary provide a retry without losing the user's current session.
const handleChunkError = (msg: string) => {
  if (!/Importing a module script failed|Failed to fetch dynamically imported module|ChunkLoadError/i.test(msg)) return;
  console.error("Module chunk failed to load; automatic refresh suppressed to preserve user work.");
};
window.addEventListener("error", (e) => handleChunkError(e?.message || ""));
window.addEventListener("unhandledrejection", (e: PromiseRejectionEvent) => {
  const reason = e.reason;
  handleChunkError(reason instanceof Error ? reason.message : String(reason || ""));
});

// Preview only: when the preview server restarts while this tab stays open, a
// later hot update can load a second copy of the router next to the one already
// running, and every page then fails with "may be used only in the context of a
// <Router>". The tab cannot recover on its own, so reload it once. The published
// app is built as one bundle, cannot get into this state and never runs this.
if (import.meta.env.DEV) {
  const RELOAD_KEY = "genie:dev-stale-reload-at";
  window.addEventListener("error", (e) => {
    if (!/may be used only in the context of a <Router>/.test(e?.message || "")) return;
    try {
      const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
      if (Date.now() - last < 30_000) return; // never loop
      sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
    } catch {
      return;
    }
    console.warn("Preview held two copies of the app after a restart; reloading once.");
    window.location.reload();
  });
}

createRoot(document.getElementById("root")!).render(<App />);

