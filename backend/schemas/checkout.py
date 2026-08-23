from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field


class CheckoutItem(BaseModel):
    sku: str
    quantity: int = Field(1, ge=1)
    price_paise: int = Field(..., description="Price in integer paise")
    name: Optional[str] = None


class CheckoutIntent(BaseModel):
    intent_id: str
    buyer_agent_id: str = "buyer_agent"
    session_id: str
    budget_paise: int
    items: List[CheckoutItem]


class DirectCheckoutRequest(BaseModel):
    sku: str
    quantity: int = Field(1, ge=1)
    budget_paise: int = Field(..., description="Budget in paise")
    session_id: Optional[str] = None
    discount_percent: Optional[float] = 0.0


class OrderResponse(BaseModel):
    id: Optional[int] = None
    intent_id: str
    session_id: str
    buyer_agent_id: str
    razorpay_order_id: Optional[str] = None
    amount_paise: int
    currency: str = "INR"
    receipt: str
    status: str  # "CREATED", "HELD", "FAILED", "COMPLETED", "REJECTED"
    message: Optional[str] = None
    decision: Optional[Dict[str, Any]] = None
