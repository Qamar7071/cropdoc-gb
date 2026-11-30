"""All API routes, mounted under /api by app.main."""

from fastapi import APIRouter

from app.api import (
    admin,
    assistant,
    auth,
    community,
    contribute,
    crops,
    diseases,
    farm,
    field_intel,
    health,
    i18n,
    predict,
    scans,
    stats,
    weather,
)

router = APIRouter()
for module in (
    health,
    predict,
    scans,
    stats,
    diseases,
    crops,
    assistant,
    weather,
    farm,
    i18n,
    community,
    auth,
    admin,
    field_intel,
    contribute,
):
    router.include_router(module.router)
