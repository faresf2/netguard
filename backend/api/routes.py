from collections.abc import Iterator
import logging
from typing import Annotated, BinaryIO

from anyio import to_thread
from fastapi import APIRouter, File, HTTPException, Request, UploadFile
from fastapi.responses import StreamingResponse
from starlette.background import BackgroundTask

from backend.ml.preprocessing import MAX_CSV_BYTES, InvalidCSV
from backend.schemas.analysis import (
    AnalysisMetadata,
    AnalysisResponse,
    ErrorDetail,
    ErrorResponse,
    HealthResponse,
)

router = APIRouter()
logger = logging.getLogger(__name__)


def analysis_json(metadata: AnalysisMetadata, predictions: BinaryIO) -> Iterator[bytes]:
    try:
        yield metadata.model_dump_json().encode("utf-8")[:-1] + b',"predictions":['
        while block := predictions.read(128 * 1024):
            yield block
        yield b"]}"
    finally:
        predictions.close()


def api_error(status: int, code: str, message: str, **fields) -> HTTPException:
    return HTTPException(status, detail=ErrorDetail(code=code, message=message, **fields).model_dump())


@router.get("/health", response_model=HealthResponse)
async def health(request: Request) -> HealthResponse:
    return HealthResponse(model=request.app.state.model_status)


@router.post(
    "/analyze",
    response_model=AnalysisResponse,
    responses={status: {"model": ErrorResponse} for status in (400, 413, 422, 500, 503)},
)
async def analyze(
    request: Request, file: Annotated[UploadFile | None, File()] = None
) -> StreamingResponse:
    if file is None:
        raise api_error(400, "missing_file", "Select a CSV file to analyze.")
    filename = (file.filename or "").replace("\\", "/").rsplit("/", 1)[-1]
    if not filename.lower().endswith(".csv"):
        raise api_error(400, "invalid_file_type", "Only files with a .csv extension are accepted.")
    if file.size == 0:
        raise api_error(400, "empty_file", "The selected file is empty.")
    if file.size is not None and file.size > MAX_CSV_BYTES:
        raise api_error(413, "file_too_large", "The CSV exceeds the 25 MiB upload limit.")

    model = request.app.state.model
    if model is None:
        model_status = request.app.state.model_status
        message = model_status.message
        if model_status.missing_artifacts:
            message += " Missing: " + ", ".join(model_status.missing_artifacts) + "."
        raise api_error(503, "model_unavailable", message)

    try:
        metadata, predictions = await to_thread.run_sync(
            model.analyze, file.file, filename, limiter=request.app.state.analysis_workers
        )
    except InvalidCSV as error:
        raise api_error(422, "invalid_csv", str(error), missing_features=error.missing_features) from error
    except Exception as error:
        logger.exception("CSV analysis failed.")
        raise api_error(500, "analysis_failed", "The model could not complete this analysis.") from error

    return StreamingResponse(
        analysis_json(metadata, predictions),
        media_type="application/json",
        background=BackgroundTask(predictions.close),
    )
