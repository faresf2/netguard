import type { AnalysisResponse, HealthResponse } from "../types/analysis";

const apiBase = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "");

export const MAX_CSV_BYTES = 25 * 1024 * 1024;

export type UploadProgress =
  | { stage: "uploading"; percent: number | null }
  | { stage: "analyzing" };

export class ApiError extends Error {
  constructor(message: string, public readonly missingFeatures: string[] = []) {
    super(message);
  }
}

export async function getHealth(signal: AbortSignal): Promise<HealthResponse> {
  const response = await fetch(`${apiBase}/api/health`, { signal });
  if (!response.ok) throw new Error("Could not reach the NetGuard API.");
  return response.json();
}

export function analyzeFile(file: File, onProgress: (progress: UploadProgress) => void) {
  return new Promise<AnalysisResponse>((resolve, reject) => {
    // An XHR upload gives byte progress while using the same multipart REST endpoint.
    const request = new XMLHttpRequest();
    request.open("POST", `${apiBase}/api/analyze`);
    request.responseType = "json";
    request.upload.onprogress = ({ loaded, total, lengthComputable }) => {
      onProgress({ stage: "uploading", percent: lengthComputable ? Math.round(100 * loaded / total) : null });
    };
    request.upload.onload = () => onProgress({ stage: "analyzing" });
    request.onload = () => {
      const payload = request.response;
      if (request.status === 200 && Array.isArray(payload?.predictions)) {
        resolve(payload as AnalysisResponse);
        return;
      }
      const detail = payload?.detail;
      reject(new ApiError(
        detail?.message ?? (typeof detail === "string" ? detail : `Analysis failed (HTTP ${request.status}).`),
        detail?.missing_features,
      ));
    };
    request.onerror = () => reject(new ApiError("Could not reach NetGuard. Check that the backend is running."));
    const body = new FormData();
    body.append("file", file);
    request.send(body);
  });
}
