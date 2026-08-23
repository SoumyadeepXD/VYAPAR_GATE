from typing import Optional, Dict, Any
from pydantic import BaseModel


class FailureModeToggleRequest(BaseModel):
    enabled: bool


class DemoStatusResponse(BaseModel):
    success: bool = True
    failureMode: bool
    sessionCapPaise: int
    velocityCapPaise: int
    discountCeilingPercent: int
    localModel: str
    localBackend: str
    externalApi: bool = False


class ScenarioResponse(BaseModel):
    success: bool = True
    scenario: str
    result: Dict[str, Any]
