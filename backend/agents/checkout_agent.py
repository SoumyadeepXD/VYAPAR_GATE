import uuid
from typing import Optional, Dict, Any
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from backend.core.security import validate_agent_permission
from backend.database.db import AsyncSessionLocal
from backend.database.models import CheckoutIntent as DBCheckoutIntent
from backend.schemas.checkout import CheckoutIntent, OrderResponse
from backend.schemas.gatekeeper import GateAction, GateDecision
from backend.services.catalog_service import CatalogService
from backend.services.audit_service import AuditService
from backend.services.payment_service import payment_service
from backend.agents.gatekeeper import Gatekeeper


class CheckoutAgent:
    AGENT_ID = "checkout_agent"

    @classmethod
    async def process_checkout(
        cls,
        intent: CheckoutIntent,
        discount_percent: float = 0.0,
        db_session: Optional[AsyncSession] = None,
    ) -> OrderResponse:
        """
        Execute deterministic checkout orchestration:
        Intent Validation -> Gatekeeper Verification -> Approved Payment Execution.
        """
        validate_agent_permission(cls.AGENT_ID, "create_order")

        session_id = intent.session_id
        intent_id = intent.intent_id
        buyer_agent_id = intent.buyer_agent_id
        budget_paise = intent.budget_paise

        if not intent.items:
            return OrderResponse(
                intent_id=intent_id,
                session_id=session_id,
                buyer_agent_id=buyer_agent_id,
                amount_paise=0,
                receipt=intent_id,
                status="REJECTED",
                message="Checkout intent contains no items.",
            )

        primary_item = intent.items[0]
        sku = primary_item.sku
        quantity = primary_item.quantity

        # 1. Fetch Merchant Product
        product = await CatalogService.get_product_by_sku(sku, db_session)
        if not product:
            total_paise = primary_item.price_paise * quantity
        else:
            total_paise = product.price_paise * quantity

        # Apply any discount requested
        if discount_percent > 0:
            discount_amount = int(total_paise * (discount_percent / 100.0))
            total_paise = max(0, total_paise - discount_amount)

        # 2. Persist or Update Intent in DB (Idempotent check)
        async def _save_or_update_intent(s: AsyncSession):
            stmt = select(DBCheckoutIntent).where(DBCheckoutIntent.intent_id == intent_id)
            res = await s.execute(stmt)
            existing_intent = res.scalar_one_or_none()
            if not existing_intent:
                db_intent = DBCheckoutIntent(
                    intent_id=intent_id,
                    session_id=session_id,
                    buyer_agent_id=buyer_agent_id,
                    budget_paise=budget_paise,
                    status="PENDING",
                    payload=intent.model_dump(),
                )
                s.add(db_intent)
                await s.commit()

        if db_session:
            await _save_or_update_intent(db_session)
        else:
            async with AsyncSessionLocal() as session:
                await _save_or_update_intent(session)

        # 3. Log Checkout Request
        await AuditService.record_audit(
            session_id=session_id,
            agent=cls.AGENT_ID,
            action="create_order",
            status="REQUESTED",
            result="initiating_checkout",
            reason=f"Checkout requested for SKU '{sku}' (Qty: {quantity}) Total: ₹{total_paise/100:.2f}",
            amount_paise=total_paise,
            metadata={"intent_id": intent_id, "sku": sku, "quantity": quantity, "budget_paise": budget_paise},
            db_session=db_session,
        )

        # 4. Formulate Gatekeeper Action & Call Deterministic Gatekeeper
        gate_action = GateAction(
            agent_id=cls.AGENT_ID,
            action="create_order",
            sku=sku,
            amount_paise=total_paise,
            budget_paise=budget_paise,
            quantity=quantity,
            discount_percent=discount_percent,
            session_id=session_id,
            intent_id=intent_id,
            buyer_agent_id=buyer_agent_id,
        )

        gate_decision: GateDecision = await Gatekeeper.gatekeep(gate_action, db_session)

        # 5. Handle Gatekeeper Decision
        if gate_decision.result != "approved":
            return OrderResponse(
                intent_id=intent_id,
                session_id=session_id,
                buyer_agent_id=buyer_agent_id,
                amount_paise=total_paise,
                receipt=intent_id,
                status="REJECTED",
                message=f"Transaction blocked by Gatekeeper: {gate_decision.reason}",
                decision=gate_decision.model_dump(),
            )

        # 6. Approved: Pass to Approved Payment Service (Razorpay Test Mode)
        payment_result = await payment_service.create_order(
            gate_decision=gate_decision,
            intent_id=intent_id,
            session_id=session_id,
            buyer_agent_id=buyer_agent_id,
            amount_paise=total_paise,
            receipt=intent_id,
            currency="INR",
            db_session=db_session,
        )

        return OrderResponse(
            id=payment_result.get("id"),
            intent_id=intent_id,
            session_id=session_id,
            buyer_agent_id=buyer_agent_id,
            razorpay_order_id=payment_result.get("razorpay_order_id"),
            amount_paise=total_paise,
            currency="INR",
            receipt=intent_id,
            status=payment_result.get("status", "CREATED"),
            message=payment_result.get("message"),
            decision=gate_decision.model_dump(),
        )
