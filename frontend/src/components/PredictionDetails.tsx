import { Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatCount, formatFlow, formatPercent } from "../services/format";
import type { Prediction } from "../types/analysis";

export function PredictionDetails({ prediction, featureNames, onClose }: {
  prediction: Prediction;
  featureNames: string[];
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [search, setSearch] = useState("");
  useEffect(() => {
    const element = dialog.current!;
    if (!element.open) element.showModal();
  }, []);

  const query = search.trim().toLowerCase();
  const features = featureNames
    .map((name, index) => ({ name, value: prediction.values[index] }))
    .filter(({ name }) => !query || name.toLowerCase().includes(query));

  return (
    <dialog
      ref={dialog}
      className="details-dialog"
      aria-labelledby="details-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      <div className="dialog-header">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="details-title">Row {formatCount(prediction.row)}</h2>
            <p className="flex items-center gap-2">
              <span className={`verdict verdict-${prediction.prediction.toLowerCase()}`}>{prediction.prediction}</span>
              <span>{prediction.confidence === null ? "Confidence unavailable" : `${formatPercent(prediction.confidence)} confidence`}</span>
            </p>
          </div>
          <button type="button" className="button icon-button" aria-label="Close row details"
            onClick={() => dialog.current?.close()}><X size={19} /></button>
        </div>
        <label className="search-field dialog-search flex items-center gap-2">
          <Search size={15} />
          <input type="search" aria-label="Filter features" placeholder="Filter features…"
            value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
      </div>
      <dl className="feature-details">
        {features.map(({ name, value }) => (
          <div key={name}><dt>{name}</dt><dd>{formatFlow(value)}</dd></div>
        ))}
      </dl>
      {!features.length && <p className="no-matches">No features match “{search}”.</p>}
    </dialog>
  );
}
