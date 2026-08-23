from fastapi import APIRouter
from backend.ai.model_manager import model_manager
from backend.schemas.system import ModelStatusResponse, SystemHealthResponse

router = APIRouter(tags=["System"])


@router.get("/health", response_model=SystemHealthResponse)
async def get_health():
    """Health check endpoint."""
    return SystemHealthResponse(
        status="healthy",
        app="Vyapar Gate",
        version="1.0.0",
        local_ai=True,
        gatekeeper="deterministic",
        razorpay_mode="TEST_MODE",
    )


@router.get("/api/system/model", response_model=ModelStatusResponse)
async def get_model_status():
    """Returns local model information and hardware acceleration status."""
    info = model_manager.get_system_model_info()
    return ModelStatusResponse(**info)
