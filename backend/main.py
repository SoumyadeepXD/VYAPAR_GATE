import os
from contextlib import asynccontextmanager
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

from backend.core.config import settings
from backend.database.seed import seed_database
from backend.services.audit_service import AuditService
from backend.api.websocket import ws_manager
from backend.api.routes_system import router as system_router
from backend.api.routes_catalog import router as catalog_router
from backend.api.routes_buyer import router as buyer_router
from backend.api.routes_checkout import router as checkout_router
from backend.api.routes_audit import router as audit_router
from backend.api.routes_demo import router as demo_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    # 1. Startup: Initialize and Seed SQLite Database
    await seed_database()

    # 2. Record system boot in append-only audit trail
    await AuditService.record_audit(
        session_id="system_init",
        agent="GATEKEEPER",
        action="system_boot",
        status="SUCCESS",
        result="online",
        reason=f"Vyapar Gate running locally with {settings.MODEL_NAME} ({settings.MODEL_BACKEND}). Zero external AI APIs configured.",
        amount_paise=0,
        metadata={
            "local_model": settings.MODEL_NAME,
            "backend": settings.MODEL_BACKEND,
            "session_cap_paise": settings.SESSION_CAP_PAISE,
            "velocity_cap_paise": settings.VELOCITY_CAP_PAISE,
            "discount_ceiling_percent": settings.DISCOUNT_CEILING_PERCENT,
        },
    )

    yield
    # Shutdown logic if any


app = FastAPI(
    title="Vyapar Gate",
    description="A bounded, gated, auditable multi-agent commerce system running local AI (Zero Cloud AI APIs).",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS Middleware for React Vite dev server
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include Routers
app.include_router(system_router)
app.include_router(catalog_router)
app.include_router(buyer_router)
app.include_router(checkout_router)
app.include_router(audit_router)
app.include_router(demo_router)


# Realtime WebSocket Endpoint for Live Audit Stream
@app.websocket("/ws/audit")
async def websocket_audit_endpoint(websocket: WebSocket):
    await ws_manager.connect(websocket)
    try:
        while True:
            # Keep connection open and await any client heartbeat
            data = await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)
    except Exception:
        ws_manager.disconnect(websocket)


# Mount Static Frontend if built
frontend_dist = os.path.join(os.path.dirname(__file__), "..", "frontend", "dist")
if os.path.exists(frontend_dist):
    app.mount("/assets", StaticFiles(directory=os.path.join(frontend_dist, "assets")), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        if full_path.startswith("api/") or full_path.startswith("ws/") or full_path == "health":
            return None
        index_file = os.path.join(frontend_dist, "index.html")
        if os.path.exists(index_file):
            return FileResponse(index_file)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "backend.main:app",
        host=settings.HOST,
        port=settings.PORT,
        reload=True,
    )
