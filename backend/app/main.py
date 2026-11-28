from fastapi import FastAPI

from .api.health import router as health_router
from .api.plans import router as plan_router

app = FastAPI(title="PARICHAY In")
app.include_router(health_router, prefix="/api")
app.include_router(plan_router, prefix="/api")
