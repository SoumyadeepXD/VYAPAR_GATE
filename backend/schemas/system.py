from typing import Optional, Dict, Any
from pydantic import BaseModel


class ModelStatusResponse(BaseModel):
    model: str
    backend: str
    device: str
    local: bool = True
    gpu: str
    vram_mb: Optional[int] = None
    external_api: bool = False
    status: str
    inference_mode: str
    details: Optional[Dict[str, Any]] = None


class SystemHealthResponse(BaseModel):
    status: str
    app: str = "Vyapar Gate"
    version: str = "1.0.0"
    local_ai: bool = True
    gatekeeper: str = "deterministic"
    razorpay_mode: str = "TEST_MODE"
