import { Activity, AlertCircle, ArrowUpRight, Download, FileSpreadsheet, ShieldAlert, Upload } from "lucide-react";
import { lazy, Suspense } from "react";
import { PredictionsTable } from "../components/PredictionsTable";
import { exportPredictions } from "../services/export";
import { formatCount, formatPercent } from "../services/format";
import type { AnalysisResponse } from "../types/analysis";

const AnalysisCharts = lazy(() => import("../components/AnalysisCharts"));

export function DashboardPage({ result, onUpload }: { result: AnalysisResponse; onUpload: () => void }) {
  const { summary } = result;
  const metrics = [
    { label: "Records analyzed", value: formatCount(summary.total_records), icon: Activity, tone: "neutral" },
    { label: "Attack flows", value: formatCount(summary.attack_flows), icon: ShieldAlert, tone: "attack" },
    { label: "Attack rate", value: formatPercent(summary.attack_rate), icon: ArrowUpRight, tone: "attack" },
  ];

  return (
    <div className="dashboard-page">
      <div className="dashboard-heading">
        <div className="page-heading">
          <h1>Analysis results</h1>
          <p className="result-file">
            <FileSpreadsheet size={15} /> <span>{result.filename}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button className="button secondary" type="button" onClick={onUpload}><Upload size={15} /> Upload another file</button>
          <button className="button primary" type="button" onClick={() => exportPredictions(result)}>
            <Download size={15} /> Export CSV
          </button>
        </div>
      </div>

      <section className="metric-grid" aria-label="Summary statistics">
        {metrics.map(({ label, value, icon: Icon, tone }) => (
          <div className={`panel metric-card tone-${tone}`} key={label}>
            <div className="metric-label flex items-center justify-between gap-2">
              <h2>{label}</h2><span className="metric-icon"><Icon size={16} /></span>
            </div>
            <p>{value}</p>
          </div>
        ))}
      </section>
      {summary.skipped_records > 0 && (
        <p className="skipped-note" role="status">
          <AlertCircle size={15} />
          <span>
            Skipped {formatCount(summary.skipped_records)} of {formatCount(summary.skipped_records + summary.total_records)}
            {" "}records with missing or infinite feature values. Statistics and export use the analyzed records.
          </span>
        </p>
      )}

      <Suspense fallback={<p className="chart-loading" role="status">Loading charts…</p>}>
        <AnalysisCharts summary={summary} predictions={result.predictions} />
      </Suspense>
      <PredictionsTable featureNames={result.feature_names} predictions={result.predictions} />
    </div>
  );
}
