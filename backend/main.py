from contextlib import asynccontextmanager
import logging
import os

from anyio import CapacityLimiter, to_thread
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.api.routes import router
from backend.ml.model_service import ModelUnavailable, load_model
from backend.schemas.analysis import ModelStatus

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.model = None
    app.state.analysis_workers = CapacityLimiter(2)
    try:
        app.state.model = await to_thread.run_sync(load_model)
        app.state.model_status = ModelStatus(status="ready", message="Model and scaler loaded.")
    except ModelUnavailable as error:
        logger.warning("%s", error)
        app.state.model_status = ModelStatus(
            status="unavailable", message=str(error), missing_artifacts=error.missing_artifacts
        )
    except Exception:
        logger.exception("Could not load the model artifacts.")
        app.state.model_status = ModelStatus(
            status="unavailable", message="The model artifacts could not be loaded."
        )
    yield


app = FastAPI(title="NetGuard", lifespan=lifespan)
origins = os.getenv("NETGUARD_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in origins.split(",") if origin.strip()],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)
app.include_router(router, prefix="/api")
