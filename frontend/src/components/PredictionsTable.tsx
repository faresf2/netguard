import {
  ArrowDown, ArrowDownUp, ArrowUp, ChevronLeft, ChevronRight, Eye, Search,
} from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import { formatCount, formatFlow, formatPercent } from "../services/format";
import type { Prediction, Verdict } from "../types/analysis";
import { PredictionDetails } from "./PredictionDetails";

const PAGE_SIZE = 10;
type Filter = "All" | Verdict;
type SortKey = "row" | "prediction" | "confidence" | number;
type Sort = { key: SortKey; direction: "ascending" | "descending" };

function compareRows(a: Prediction, b: Prediction, { key, direction }: Sort) {
  const multiplier = direction === "ascending" ? 1 : -1;
  if (typeof key === "number") return (a.values[key] - b.values[key]) * multiplier;
  if (key === "prediction") return a.prediction.localeCompare(b.prediction) * multiplier;
  if (key === "row") return (a.row - b.row) * multiplier;
  if (a.confidence === null) return b.confidence === null ? 0 : 1;
  if (b.confidence === null) return -1;
  return (a.confidence - b.confidence) * multiplier;
}

export function PredictionsTable({ featureNames, predictions }: { featureNames: string[]; predictions: Prediction[] }) {
  const [filter, setFilter] = useState<Filter>("All");
  const [search, setSearch] = useState("");
  const query = useDeferredValue(search.trim().toLowerCase());
  const [sort, setSort] = useState<Sort>({ key: "row", direction: "ascending" });
  const [page, setPage] = useState(1);
  const [details, setDetails] = useState<Prediction | null>(null);
  const preferred = ["Flow Duration", "Total Fwd Packets"]
    .map((name) => featureNames.indexOf(name)).filter((index) => index !== -1);
  const featureColumns = [...new Set([...preferred, 0, 1])].filter((i) => i < featureNames.length).slice(0, 2);
  const columns: { key: SortKey; label: string }[] = [
    { key: "row", label: "Row" },
    { key: "prediction", label: "Prediction" },
    { key: "confidence", label: "Confidence" },
    ...featureColumns.map((key) => ({ key, label: featureNames[key] })),
  ];

  const counts = useMemo<Record<Filter, number>>(() => {
    const tally: Record<Filter, number> = { All: predictions.length, BENIGN: 0, ATTACK: 0 };
    for (const row of predictions) tally[row.prediction] += 1;
    return tally;
  }, [predictions]);

  const matching = useMemo(() => {
    const filtered = predictions.filter((row) => {
      if (filter !== "All" && filter !== row.prediction) return false;
      return !query
        || row.prediction.toLowerCase().includes(query)
        || String(row.row).includes(query)
        || (row.confidence !== null && (String(row.confidence).includes(query) || formatPercent(row.confidence).includes(query)))
        || row.values.some((value) => String(value).includes(query));
    });
    if (sort.key === "row" && sort.direction === "ascending") return filtered;
    return filtered.sort((a, b) => compareRows(a, b, sort));
  }, [predictions, filter, query, sort]);

  const pages = Math.max(1, Math.ceil(matching.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const offset = (currentPage - 1) * PAGE_SIZE;
  const rows = matching.slice(offset, offset + PAGE_SIZE);

  function sortBy(key: SortKey) {
    setSort({ key, direction: sort.key === key && sort.direction === "ascending" ? "descending" : "ascending" });
    setPage(1);
  }

  return (
    <section className="panel predictions-panel" aria-labelledby="predictions-title">
      <div className="table-heading">
        <h2 id="predictions-title">Flow predictions</h2>
        <p>Inspect individual predictions and their input features.</p>
      </div>
      <div className="table-tools flex flex-wrap items-center justify-between gap-3">
        <div className="filters" role="group" aria-label="Filter by prediction">
          {(["All", "BENIGN", "ATTACK"] as const).map((option) => (
            <button
              type="button" key={option} aria-pressed={filter === option}
              onClick={() => { setFilter(option); setPage(1); }}
            >
              {option}<span>{formatCount(counts[option])}</span>
            </button>
          ))}
        </div>
        <label className="search-field flex items-center gap-2">
          <Search size={16} />
          <input type="search" aria-label="Search predictions" placeholder="Search rows, verdicts, values…"
            value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
        </label>
      </div>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Predictions table">
        <table>
          <thead>
            <tr>
              {columns.map(({ key, label }) => {
                const direction = sort.key === key ? sort.direction : undefined;
                const Icon = direction === "ascending" ? ArrowUp : direction === "descending" ? ArrowDown : ArrowDownUp;
                return (
                  <th key={key} scope="col" aria-sort={direction}>
                    <button type="button" onClick={() => sortBy(key)}>{label} <Icon size={13} /></button>
                  </th>
                );
              })}
              <th scope="col"><span className="sr-only">Feature details</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.row}>
                <td className="row-number">{formatCount(row.row)}</td>
                <td><span className={`verdict verdict-${row.prediction.toLowerCase()}`}>{row.prediction}</span></td>
                <td>{row.confidence === null ? "—" : (
                  <div className="confidence flex items-center gap-2.5">
                    <span>{formatPercent(row.confidence)}</span>
                    <span className="confidence-track" aria-hidden="true">
                      <i style={{ width: `${row.confidence * 100}%` }} />
                    </span>
                  </div>
                )}</td>
                {featureColumns.map((index) => <td key={index} className="flow-value">{formatFlow(row.values[index])}</td>)}
                <td className="row-actions">
                  <button className="button icon-button" type="button" aria-label={`View row ${row.row} details`}
                    title="View feature details" onClick={() => setDetails(row)}><Eye size={16} /></button>
                </td>
              </tr>
            ))}
            {!rows.length && <tr><td className="no-matches" colSpan={columns.length + 1}>No predictions match your search or filter.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="table-footer flex flex-wrap items-center justify-between gap-3">
        <p aria-live="polite">
          {matching.length ? `Showing ${formatCount(offset + 1)}–${formatCount(offset + rows.length)} of ${formatCount(matching.length)} records` : "0 records"}
        </p>
        <div className="pagination flex items-center gap-2" aria-label="Table pagination">
          <button type="button" className="button icon-button" aria-label="Previous page" disabled={currentPage === 1}
            onClick={() => setPage(currentPage - 1)}><ChevronLeft size={17} /></button>
          <span>Page {formatCount(currentPage)} of {formatCount(pages)}</span>
          <button type="button" className="button icon-button" aria-label="Next page" disabled={currentPage === pages}
            onClick={() => setPage(currentPage + 1)}><ChevronRight size={17} /></button>
        </div>
      </div>
      {details && <PredictionDetails prediction={details} featureNames={featureNames} onClose={() => setDetails(null)} />}
    </section>
  );
}
