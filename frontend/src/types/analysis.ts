export type Verdict = "BENIGN" | "ATTACK";

export interface HealthResponse {
  status: "ok";
  model: {
    status: "ready" | "unavailable";
    message: string;
    missing_artifacts: string[];
  };
}

export interface Summary {
  total_records: number;
  skipped_records: number;
  benign_flows: number;
  attack_flows: number;
  benign_rate: number;
  attack_rate: number;
}

export interface Prediction {
  row: number;
  prediction: Verdict;
  confidence: number | null;
  values: number[];
}

export interface AnalysisResponse {
  filename: string;
  feature_names: string[];
  summary: Summary;
  predictions: Prediction[];
}
