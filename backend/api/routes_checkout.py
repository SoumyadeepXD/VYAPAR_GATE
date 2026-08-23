import uuid
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from backend.database.db import get_db
from backend.database.models import Order
from backend.schemas.checkout import (
    DirectCheckoutRequest,
    CheckoutIntent,
    CheckoutItem,
    OrderResponse,
)
from backend.services.catalog_service import CatalogService
from backend.agents.checkout_agent import CheckoutAgent

router = APIRouter(prefix="/api", tags=["Checkout"])


@router.post("/checkout", response_model=OrderResponse)
async def process_checkout(
    req: DirectCheckoutRequest,
    db: AsyncSession = Depends(get_db),
):
    """Direct checkout endpoint passing through Gatekeeper and Razorpay Test Mode."""
    session_id = req.session_id or f"sess_{uuid.uuid4().hex[:10]}"
    product = await CatalogService.get_product_by_sku(req.sku, db_session=db)
    price_paise = product.price_paise if product else 0

    intent = CheckoutIntent(
        intent_id=f"int_{uuid.uuid4().hex[:10]}",
        buyer_agent_id="direct_buyer",
        session_id=session_id,
        budget_paise=req.budget_paise,
        items=[
            CheckoutItem(
                sku=req.sku,
                quantity=req.quantity,
                price_paise=price_paise,
                name=product.name if product else req.sku,
            )
        ],
    )

    return await CheckoutAgent.process_checkout(
        intent=intent,
        discount_percent=req.discount_percent or 0.0,
        db_session=db,
    )


@router.get("/orders/{order_id}")
async def get_order(order_id: int, db: AsyncSession = Depends(get_db)):
    """Retrieve an existing order by ID."""
    stmt = select(Order).where(Order.id == order_id)
    res = await db.execute(stmt)
    order = res.scalar_one_or_none()
    if not order:
        raise HTTPException(status_code=404, detail=f"Order #{order_id} not found")
    return {
        "id": order.id,
        "intent_id": order.intent_id,
        "session_id": order.session_id,
        "buyer_agent_id": order.buyer_agent_id,
        "razorpay_order_id": order.razorpay_order_id,
        "amount_paise": order.amount_paise,
        "currency": order.currency,
        "receipt": order.receipt,
        "status": order.status,
        "created_at": order.created_at.isoformat() + "Z",
        "updated_at": order.updated_at.isoformat() + "Z",
    }
