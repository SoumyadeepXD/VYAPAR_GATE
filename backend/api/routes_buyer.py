import uuid
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from backend.database.db import get_db
from backend.schemas.buyer import BuyerChatRequest, BuyerChatResponse
from backend.agents.buyer_agent import buyer_agent

router = APIRouter(prefix="/api/buyer", tags=["AI Buyer"])


@router.post("/chat", response_model=BuyerChatResponse)
async def buyer_chat(
    req: BuyerChatRequest,
    db: AsyncSession = Depends(get_db),
):
    """
    Local AI Buyer chat endpoint.
    Performs autonomous catalog search, intent formulation, Gatekeeper verification,
    and Razorpay Test Mode order generation using only local inference.
    """
    session_id = req.session_id or f"sess_{uuid.uuid4().hex[:10]}"
    data = await buyer_agent.run_shopping_session(
        user_message=req.message,
        budget_paise=req.budget_paise,
        session_id=session_id,
        db_session=db,
    )
    return BuyerChatResponse(success=True, data=data)
