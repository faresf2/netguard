from typing import Literal

from pydantic import BaseModel, Field

Verdict = Literal["BENIGN", "ATTACK"]


class ModelStatus(BaseModel):
    status: Literal["ready", "unavailable"]
    message: str
    missing_artifacts: list[str] = Field(default_factory=list)


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    model: ModelStatus


class ErrorDetail(BaseModel):
    code: str
    message: str
    missing_features: list[str] = Field(default_factory=list)


class ErrorResponse(BaseModel):
    detail: ErrorDetail


class Summary(BaseModel):
    total_records: int
    skipped_records: int
    benign_flows: int
    attack_flows: int
    benign_rate: float
    attack_rate: float


class Prediction(BaseModel):
    row: int
    prediction: Verdict
    confidence: float | None
    values: list[float]


class AnalysisMetadata(BaseModel):
    filename: str
    feature_names: list[str]
    summary: Summary


class AnalysisResponse(AnalysisMetadata):
    predictions: list[Prediction]
