from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field


class BuyerChatRequest(BaseModel):
    message: str = Field(..., description="User query or shopping intent")
    budget_paise: int = Field(200000, description="Buyer budget in paise (default ₹2,000)")
    session_id: Optional[str] = None


class ProductSelectedInfo(BaseModel):
    sku: str
    name: str
    description: str
    price_paise: int


class CheckoutResultInfo(BaseModel):
    status: str
    message: Optional[str] = None
    decision: Optional[Dict[str, Any]] = None
    razorpay_order_id: Optional[str] = None


class BuyerChatResponseData(BaseModel):
    reply: str
    agent: str = "buyer_agent"
    model: str = "Qwen/Qwen3-8B"
    local: bool = True
    action: Optional[str] = None
    intent_id: Optional[str] = None
    thought_process: List[str] = Field(default_factory=list)
    product_selected: Optional[ProductSelectedInfo] = None
    checkout_result: Optional[CheckoutResultInfo] = None


class BuyerChatResponse(BaseModel):
    success: bool = True
    data: BuyerChatResponseData
