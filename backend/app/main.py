from fastapi import FastAPI

from .api.documents import router as document_router
from .api.health import router as health_router
from .api.plans import router as plan_router
from .api.speech import router as speech_router
from .limits import RequestLimits
from .places import router as places_router

app = FastAPI(title="PARICHAY In")
app.include_router(health_router, prefix="/api")
app.include_router(plan_router, prefix="/api")
app.include_router(document_router, prefix="/api")
app.include_router(speech_router, prefix="/api")
app.include_router(places_router, prefix="/api")
app.add_middleware(RequestLimits)
