"""FastAPI application factory.

One process serves everything: the JSON API under ``/api`` and the built React app
(``frontend/dist``) for every other path, so the farmer only runs a single command.
"""

from __future__ import annotations

import logging
import threading
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app import __version__
from app.api import router as api_router
from app.config import Settings, with_writable_storage
from app.db import init_db
from app.ratelimit import RateLimitMiddleware
from app.services.assistant import Assistant, AssistantConfig
from app.services.auth import ensure_bootstrap_admin
from app.services.crops import CropLibrary
from app.services.diseases import DiseaseLibrary
from app.services.inference import InferenceService
from app.services.metrics import Metrics
from app.services.quality import QualityThresholds
from app.services.weather import WeatherService


def create_app(settings: Settings | None = None) -> FastAPI:
    """Build the app. Tests pass custom ``Settings`` pointing at temporary folders."""
    settings = settings or Settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        try:
            ensure_ready(app)
        except Exception:  # never crash the server: requests report the problem (see api/deps.py)
            logger.exception("CropDoc GB start-up failed; requests will report the reason")
        yield

    app = FastAPI(
        title="CropDoc GB API",
        version=__version__,
        description="AI plant-disease scanner for Gilgit-Baltistan. General guidance only, not a diagnosis.",
        lifespan=lifespan,
    )
    app.state.settings = settings
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["GET", "POST", "DELETE"],
        allow_headers=["*"],
    )
    app.add_middleware(
        RateLimitMiddleware,
        per_minute=settings.rate_limit_per_minute,
        paths=("/api/predict", "/api/contribute"),
        trust_proxy_headers=settings.trust_proxy_headers,
    )
    app.add_middleware(
        RateLimitMiddleware,
        per_minute=settings.live_rate_limit_per_minute,
        paths=("/api/predict/live",),
        trust_proxy_headers=settings.trust_proxy_headers,
    )
    app.add_middleware(
        RateLimitMiddleware,
        per_minute=settings.assistant_rate_limit_per_minute,
        paths=("/api/assistant/chat",),
        trust_proxy_headers=settings.trust_proxy_headers,
    )
    app.add_middleware(
        RateLimitMiddleware,
        per_minute=settings.farm_rate_limit_per_minute,
        paths=("/api/farm/sync", "/api/farm/photos", "/api/consultations"),
        trust_proxy_headers=settings.trust_proxy_headers,
    )
    app.add_middleware(
        RateLimitMiddleware,
        per_minute=settings.login_rate_limit_per_minute,
        paths=("/api/auth/login",),
        trust_proxy_headers=settings.trust_proxy_headers,
    )
    app.include_router(api_router, prefix="/api")
    _mount_frontend(app, settings.frontend_dist)
    return app


logger = logging.getLogger("cropdoc")
_ready_lock = threading.Lock()


def ensure_ready(app: FastAPI) -> None:
    """Create folders, open the database and load the model + disease library (once per process).

    Normally run by the lifespan at start-up. Dependencies also call it, so the app still works on
    hosts that skip lifespan events (some serverless platforms): the first request does the loading.
    """
    if getattr(app.state, "ready", False):
        return
    with _ready_lock:
        if getattr(app.state, "ready", False):
            return
        settings = with_writable_storage(app.state.settings)
        app.state.settings = settings
        app.state.session_factory = init_db(settings.db_url)
        with app.state.session_factory() as session:
            if ensure_bootstrap_admin(session, settings.admin_username, settings.admin_password):
                logger.info("created the first administrator account '%s'", settings.admin_username)
        app.state.metrics = Metrics()
        app.state.inference = InferenceService.load(settings.model_dir)
        app.state.diseases = DiseaseLibrary.load(settings.diseases_file)
        app.state.crops = CropLibrary.load(settings.crops_file, settings.tips_file)
        app.state.quality = QualityThresholds.load(settings.model_dir / "quality.json")
        app.state.assistant = Assistant(
            app.state.diseases,
            app.state.crops,
            AssistantConfig(model=settings.assistant_model, effort=settings.assistant_effort),
        )
        app.state.weather = WeatherService(enabled=settings.weather_enabled)
        app.state.ready = True


def _mount_frontend(app: FastAPI, dist: Path) -> None:
    """Serve the built single-page app; unknown paths fall back to index.html (client routing)."""
    index = dist / "index.html"
    if not index.exists():

        @app.get("/", include_in_schema=False)
        def frontend_missing() -> JSONResponse:
            return JSONResponse(
                {
                    "detail": "Frontend not built. Run `make web-build` (or use the packaged zip). API docs: /docs"
                }
            )

        return

    assets = dist / "assets"
    if assets.exists():
        app.mount("/assets", StaticFiles(directory=assets), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa(full_path: str) -> FileResponse:
        if full_path.startswith("api/"):
            return JSONResponse({"detail": "Not Found"}, status_code=404)  # type: ignore[return-value]
        candidate = (dist / full_path).resolve()
        if full_path and candidate.is_file() and dist.resolve() in candidate.parents:
            return FileResponse(candidate)
        return FileResponse(index)


app = create_app()
