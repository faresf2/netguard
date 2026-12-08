import { useEffect, useRef, useState } from "react";
import { AppShell, type Connection } from "./components/AppShell";
import { DashboardPage } from "./pages/DashboardPage";
import { UploadPage } from "./pages/UploadPage";
import { getHealth } from "./services/api";
import type { AnalysisResponse } from "./types/analysis";

const STORAGE_KEY = "netguard.analysis";

function readSavedAnalysis(): AnalysisResponse | null {
  try {
    const saved = sessionStorage.getItem(STORAGE_KEY);
    return saved ? (JSON.parse(saved) as AnalysisResponse) : null;
  } catch {
    return null;
  }
}

function saveAnalysis(result: AnalysisResponse) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(result));
  } catch {
    // Very large analyses exceed the storage quota; they stay in memory for this session.
  }
}

export default function App() {
  const [result, setResult] = useState<AnalysisResponse | null>(readSavedAnalysis);
  const [connection, setConnection] = useState<Connection>({ status: "checking" });
  const lastAnalysis = useRef<AnalysisResponse | null>(result);

  useEffect(() => {
    const controller = new AbortController();
    getHealth(controller.signal).then(({ model }) => {
      if (model.status === "ready") {
        setConnection({ status: "ready" });
      } else {
        const missing = model.missing_artifacts;
        const message = missing.length ? `${model.message} Missing: ${missing.join(", ")}.` : model.message;
        setConnection({ status: "unavailable", message });
      }
    }).catch(() => {
      if (!controller.signal.aborted) {
        setConnection({ status: "offline", message: "Could not reach NetGuard. Check that the backend is running." });
      }
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (readSavedAnalysis() && history.state?.view !== "dashboard") {
      history.replaceState({ view: "upload" }, "");
      history.pushState({ view: "dashboard" }, "");
    }
    const sync = (event: PopStateEvent) => {
      const view = (event.state as { view?: string } | null)?.view;
      setResult(view === "dashboard" ? (readSavedAnalysis() ?? lastAnalysis.current) : null);
      window.scrollTo(0, 0);
    };
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  function showDashboard(analysis: AnalysisResponse) {
    lastAnalysis.current = analysis;
    setResult(analysis);
    saveAnalysis(analysis);
    if (history.state?.view !== "dashboard") history.pushState({ view: "dashboard" }, "");
    window.scrollTo(0, 0);
  }

  function backToUpload() {
    setResult(null);
    if (history.state?.view === "dashboard") history.back();
  }

  return (
    <AppShell connection={connection}>
      {result ? (
        <DashboardPage result={result} onUpload={backToUpload} />
      ) : (
        <UploadPage connection={connection} onAnalyzed={showDashboard} />
      )}
    </AppShell>
  );
}
