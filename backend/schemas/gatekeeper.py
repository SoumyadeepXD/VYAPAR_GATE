from typing import Optional, Dict, Any
from pydantic import BaseModel, Field


class GateAction(BaseModel):
    agent_id: str = Field(..., description="Agent requesting the action")
    action: str = Field(..., description="Action name (e.g. create_order, request_discount)")
    sku: Optional[str] = None
    amount_paise: int = Field(0, description="Amount in integer paise")
    budget_paise: int = Field(..., description="Buyer or session budget in paise")
    quantity: int = Field(1, description="Quantity requested")
    discount_percent: Optional[float] = Field(0.0, description="Discount requested in percentage")
    session_id: str
    intent_id: Optional[str] = None
    buyer_agent_id: str = "buyer_agent"


class GateDecision(BaseModel):
    decision_id: str
    requested_by: str
    action: str
    amount_paise: int
    checks: Dict[str, bool]
    result: str  # "approved" or "rejected"
    reason: str
    timestamp: str
