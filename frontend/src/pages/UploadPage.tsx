import {
  AlertCircle, ArrowRight, Check, CloudUpload, FileCheck2, FileSpreadsheet,
  LoaderCircle, Upload, X,
} from "lucide-react";
import { useRef, useState } from "react";
import type { Connection } from "../components/AppShell";
import { analyzeFile, ApiError, MAX_CSV_BYTES, type UploadProgress } from "../services/api";
import { formatBytes } from "../services/format";
import type { AnalysisResponse } from "../types/analysis";

export function UploadPage({ connection, onAnalyzed }: {
  connection: Connection;
  onAnalyzed: (result: AnalysisResponse) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const busy = progress !== null;

  function selectFile(files: FileList | null) {
    if (busy || !files?.length) return;
    setError(null);
    setFile(null);
    const picked = files[0];
    if (files.length !== 1) {
      setError(new ApiError("Select one CSV file at a time."));
    } else if (!picked.name.toLowerCase().endsWith(".csv")) {
      setError(new ApiError("Only files with a .csv extension are accepted."));
    } else if (!picked.size) {
      setError(new ApiError("The selected file is empty."));
    } else if (picked.size > MAX_CSV_BYTES) {
      setError(new ApiError("The CSV exceeds the 25 MiB upload limit."));
    } else {
      setFile(picked);
    }
  }

  async function analyze() {
    if (!file || busy) return;
    setError(null);
    setProgress({ stage: "uploading", percent: null });
    try {
      onAnalyzed(await analyzeFile(file, setProgress));
    } catch (problem) {
      setError(problem instanceof ApiError ? problem : new ApiError("Analysis could not be completed."));
    } finally {
      setProgress(null);
    }
  }

  return (
    <div className="upload-page">
      <div className="page-heading">
        <h1>Analyze network flows</h1>
        <p>Upload a network flow CSV to classify each record as benign or an attack using the trained XGBoost model.</p>
      </div>

      <div className="upload-layout">
        <section className="panel upload-card" aria-labelledby="upload-title">
          <div className="section-heading">
            <h2 id="upload-title">Upload a CSV file</h2>
            <p>Select a file containing your network flow features.</p>
          </div>

          <input
            ref={input}
            type="file"
            accept=".csv,text/csv"
            aria-label="Select a CSV file"
            hidden
            disabled={busy}
            onChange={(event) => {
              selectFile(event.currentTarget.files);
              event.currentTarget.value = "";
            }}
          />
          <div
            className={`drop-zone${dragging ? " drop-active" : ""}`}
            onDragEnter={(event) => {
              event.preventDefault();
              if (!busy && event.dataTransfer.types.includes("Files")) {
                dragDepth.current += 1;
                setDragging(true);
              }
            }}
            onDragOver={(event) => {
              event.preventDefault();
              event.dataTransfer.dropEffect = busy ? "none" : "copy";
            }}
            onDragLeave={() => {
              dragDepth.current = Math.max(0, dragDepth.current - 1);
              if (dragDepth.current === 0) setDragging(false);
            }}
            onDrop={(event) => {
              event.preventDefault();
              dragDepth.current = 0;
              setDragging(false);
              selectFile(event.dataTransfer.files);
            }}
          >
            <span className="drop-icon">{file ? <FileCheck2 size={25} /> : <CloudUpload size={26} />}</span>
            {file ? (
              <div className="file-selected" aria-live="polite">
                <p className="drop-title">{file.name}</p>
                <p className="drop-subtitle">{formatBytes(file.size)} <span>·</span> CSV file selected</p>
              </div>
            ) : (
              <div>
                <p className="drop-title">Drag and drop your CSV here</p>
                <p className="drop-subtitle">or browse to select a file from your device</p>
              </div>
            )}
            <div className="flex items-center justify-center gap-2">
              <button className="button secondary" type="button" onClick={() => input.current?.click()} disabled={busy}>
                <Upload size={15} /> {file ? "Choose a different file" : "Browse files"}
              </button>
              {file && (
                <button
                  className="button icon-button"
                  type="button"
                  aria-label="Remove selected file"
                  disabled={busy}
                  onClick={() => { setFile(null); setError(null); }}
                >
                  <X size={17} />
                </button>
              )}
            </div>
          </div>

          {connection.message && !error && (
            <div className="notice" role="status"><AlertCircle size={17} /><p>{connection.message}</p></div>
          )}
          {error && (
            <div className="notice" role="alert">
              <AlertCircle size={17} />
              <div>
                <p>{error.message}</p>
                {error.missingFeatures.length > 0 && (
                  <details open={error.missingFeatures.length <= 6}>
                    <summary>Missing columns</summary>
                    <ul>{error.missingFeatures.map((name) => <li key={name}>{name}</li>)}</ul>
                  </details>
                )}
              </div>
            </div>
          )}
          {progress && (
            <div className="progress-state" role="status">
              <div className="flex items-center gap-2.5">
                <LoaderCircle className="spinner" size={18} />
                {progress.stage === "uploading" ? "Uploading CSV…" : "Analyzing network flows…"}
              </div>
              {progress.stage === "uploading" && progress.percent !== null ? (
                <progress aria-label="Upload progress" max={100} value={progress.percent} />
              ) : (
                <p>{progress.stage === "analyzing" ? "Validating features and running the saved model." : "Sending file to the backend."}</p>
              )}
            </div>
          )}

          <div className="upload-footer flex items-center justify-between gap-3">
            <span className="file-limits"><span>CSV</span> Up to 25 MiB</span>
            <button className="button primary" type="button" disabled={!file || busy} onClick={analyze}>
              Analyze <ArrowRight size={16} />
            </button>
          </div>
        </section>

        <aside className="panel requirements-card" aria-labelledby="requirements-title">
          <div className="section-heading">
            <h2 id="requirements-title">CSV requirements</h2>
            <p>Check your file before uploading.</p>
          </div>
          <ul className="requirements-list">
            <li>
              <span className="check-icon"><Check size={13} /></span>
              <div><h3>Header row</h3><p>Use the model’s feature names. Outer whitespace and column order do not matter.</p></div>
            </li>
            <li>
              <span className="check-icon"><Check size={13} /></span>
              <div><h3>Numeric flow features</h3><p>Include every required feature. Rows with missing or infinite feature values are skipped.</p></div>
            </li>
            <li>
              <span className="check-icon"><Check size={13} /></span>
              <div><h3>Optional labels</h3><p>A <code>Label</code> column can be present. It is excluded from inference.</p></div>
            </li>
          </ul>
          <p className="requirements-note flex items-center gap-2">
            <FileSpreadsheet size={14} /> Up to 50,000 records per analysis
          </p>
        </aside>
      </div>
    </div>
  );
}
