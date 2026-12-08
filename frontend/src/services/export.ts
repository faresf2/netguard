import type { AnalysisResponse } from "../types/analysis";

function csvHeading(value: string) {
  return `"${value.replaceAll('"', '""')}"`;
}

export function exportPredictions(result: AnalysisResponse) {
  const header = ["Row", "Prediction", "Confidence", ...result.feature_names].map(csvHeading);
  const parts = [header.join(",") + "\r\n"];
  for (const row of result.predictions) {
    parts.push([row.row, row.prediction, row.confidence ?? "", ...row.values].join(",") + "\r\n");
  }
  const url = URL.createObjectURL(new Blob(parts, { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${result.filename.replace(/\.csv$/i, "")}-predictions.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
