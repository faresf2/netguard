from dataclasses import dataclass
import json
from pathlib import Path
from tempfile import TemporaryFile
from typing import BinaryIO

import joblib
import numpy as np
import pandas as pd
from pydantic import TypeAdapter
from sklearn.preprocessing import StandardScaler
from sklearn.utils.validation import check_is_fitted
from xgboost import XGBClassifier

from backend.ml.preprocessing import InvalidCSV, read_batches
from backend.schemas.analysis import AnalysisMetadata, Prediction, Summary, Verdict

MODEL_DIR = Path(__file__).with_name("models")
ARTIFACTS = ("xgboost_model.json", "scaler.joblib", "features.json", "labels.json")
prediction_batch = TypeAdapter(list[Prediction])


class ModelUnavailable(RuntimeError):
    def __init__(self, missing_artifacts: list[str]):
        super().__init__("Required model artifacts are missing.")
        self.missing_artifacts = missing_artifacts


@dataclass(frozen=True)
class ModelService:
    classifier: XGBClassifier
    scaler: StandardScaler
    features: list[str]
    labels: dict[str, Verdict]

    def analyze(self, upload: BinaryIO, filename: str) -> tuple[AnalysisMetadata, BinaryIO]:
        # Spool result batches to disk so neither Pandas nor the JSON response
        # holds all feature values in server memory.
        output = TemporaryFile(mode="w+b")
        try:
            total = attacks = skipped = 0
            for row_numbers, values, batch_skipped in read_batches(upload, self.features):
                skipped += batch_skipped
                if not len(row_numbers):
                    continue
                batch = self.predict_batch(row_numbers, values)
                encoded = prediction_batch.dump_json(batch)
                if total:
                    output.write(b",")
                output.write(encoded[1:-1])
                total += len(batch)
                attacks += sum(item.prediction == "ATTACK" for item in batch)

            if not total:
                raise InvalidCSV(
                    "No records can be analyzed: every row has a missing or infinite required feature value."
                )
            benign = total - attacks
            metadata = AnalysisMetadata(
                filename=filename,
                feature_names=self.features,
                summary=Summary(
                    total_records=total,
                    skipped_records=skipped,
                    benign_flows=benign,
                    attack_flows=attacks,
                    benign_rate=benign / total,
                    attack_rate=attacks / total,
                ),
            )
            output.seek(0)
            return metadata, output
        except BaseException:
            output.close()
            raise

    def predict_batch(self, row_numbers: np.ndarray, values: np.ndarray) -> list[Prediction]:
        scaler_input: np.ndarray | pd.DataFrame = values
        if hasattr(self.scaler, "feature_names_in_"):
            scaler_input = pd.DataFrame(values, columns=self.features)
        with np.errstate(over="ignore", invalid="ignore"):
            scaled = self.scaler.transform(scaler_input)
            model_values = scaled.astype(np.float32)
        invalid_rows = ~np.isfinite(model_values).all(axis=1)
        if invalid_rows.any():
            row = int(row_numbers[invalid_rows.argmax()])
            raise InvalidCSV(f"Data row {row:,} contains a feature outside the model's numeric range.")

        model_input: np.ndarray | pd.DataFrame = model_values
        if self.classifier.get_booster().feature_names is not None:
            model_input = pd.DataFrame(model_values, columns=self.features)
        classes = self.classifier.predict(model_input)
        predict_proba = getattr(self.classifier, "predict_proba", None)
        try:
            probabilities = predict_proba(model_input) if callable(predict_proba) else None
        except NotImplementedError:
            probabilities = None
        if probabilities is not None and (
            probabilities.shape != (len(values), len(self.labels))
            or not np.isfinite(probabilities).all()
            or (probabilities < 0).any()
            or (probabilities > 1).any()
        ):
            raise RuntimeError("The classifier returned invalid probabilities.")

        columns = {label: index for index, label in enumerate(self.classifier.classes_)}
        return [
            Prediction(
                row=int(row),
                prediction=self.labels[str(label)],
                confidence=float(probabilities[index, columns[label]])
                if probabilities is not None else None,
                values=row_values,
            )
            for index, (row, label, row_values) in enumerate(
                zip(row_numbers, classes, values.tolist(), strict=True)
            )
        ]


def load_model() -> ModelService:
    missing = [name for name in ARTIFACTS if not (MODEL_DIR / name).is_file()]
    if missing:
        raise ModelUnavailable(missing)

    features = json.loads((MODEL_DIR / "features.json").read_text(encoding="utf-8"))
    if (
        not isinstance(features, list)
        or not features
        or any(
            not isinstance(name, str) or not name.strip() or name.strip().casefold() == "label"
            for name in features
        )
        or len(features) != len({name.strip() for name in features})
    ):
        raise ValueError("features.json must list unique feature names and must exclude Label.")

    labels = json.loads((MODEL_DIR / "labels.json").read_text(encoding="utf-8"))
    if (
        not isinstance(labels, dict)
        or set(labels) != {"0", "1"}
        or sorted(labels.values()) != ["ATTACK", "BENIGN"]
    ):
        raise ValueError("labels.json must map classes 0 and 1 to BENIGN and ATTACK.")

    # These artifacts are supplied by the operator, never by API callers.
    scaler = joblib.load(MODEL_DIR / "scaler.joblib")
    if not isinstance(scaler, StandardScaler):
        raise ValueError("scaler.joblib must contain the fitted StandardScaler.")
    check_is_fitted(scaler)
    classifier = XGBClassifier()
    classifier.load_model(MODEL_DIR / "xgboost_model.json")
    classifier.set_params(n_jobs=1)

    scaler_names = getattr(scaler, "feature_names_in_", None)
    model_names = classifier.get_booster().feature_names
    if (
        scaler.n_features_in_ != len(features)
        or classifier.n_features_in_ != len(features)
        or (scaler_names is not None and scaler_names.tolist() != features)
        or (model_names is not None and model_names != features)
        or classifier.classes_.tolist() != [0, 1]
    ):
        raise ValueError("The model, scaler, feature order, and label mapping do not agree.")

    return ModelService(classifier, scaler, features, labels)
