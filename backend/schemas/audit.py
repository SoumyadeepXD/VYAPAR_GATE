from typing import Optional, Dict, Any, List
from pydantic import BaseModel, ConfigDict


class AuditLogSchema(BaseModel):
    id: str
    decision_id: Optional[str] = None
    session_id: str
    agent: str
    action: str
    status: str
    result: Optional[str] = None
    reason: Optional[str] = None
    amount_paise: int = 0
    metadata: Optional[Dict[str, Any]] = None
    timestamp: str

    model_config = ConfigDict(from_attributes=True)


class AuditLogListResponse(BaseModel):
    success: bool = True
    data: List[AuditLogSchema]
