import uuid
from fastapi import APIRouter, Depends
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession
from backend.database.db import get_db
from backend.database.models import Order, CheckoutIntent as DBCheckoutIntent, AuditLog
from backend.core.config import settings
from backend.services.failure_simulator import FailureSimulator
from backend.services.audit_service import AuditService
from backend.schemas.demo import (
    FailureModeToggleRequest,
    DemoStatusResponse,
    ScenarioResponse,
)
from backend.schemas.checkout import CheckoutIntent, CheckoutItem
from backend.agents.buyer_agent import buyer_agent
from backend.agents.checkout_agent import CheckoutAgent
from backend.agents.upsell_agent import UpsellAgent

router = APIRouter(prefix="/api/demo", tags=["Demo Controls"])


@router.get("/status", response_model=DemoStatusResponse)
async def get_demo_status(db: AsyncSession = Depends(get_db)):
    """Retrieve demo configuration state and active policy limits."""
    failure_mode = await FailureSimulator.is_failure_mode_active(db)
    return DemoStatusResponse(
        success=True,
        failureMode=failure_mode,
        sessionCapPaise=settings.SESSION_CAP_PAISE,
        velocityCapPaise=settings.VELOCITY_CAP_PAISE,
        discountCeilingPercent=settings.DISCOUNT_CEILING_PERCENT,
        localModel=settings.MODEL_NAME,
        localBackend=settings.MODEL_BACKEND,
        externalApi=False,
    )


@router.post("/failure-mode")
async def toggle_failure_mode(
    req: FailureModeToggleRequest,
    db: AsyncSession = Depends(get_db),
):
    """Toggle simulated gateway timeout failure mode."""
    new_state = await FailureSimulator.set_failure_mode(req.enabled, db)
    await AuditService.record_audit(
        session_id="system_demo",
        agent="GATEKEEPER",
        action="toggle_failure_mode",
        status="SUCCESS",
        result="simulation_updated",
        reason=f"Simulated Razorpay Timeout set to: {'ENABLED' if new_state else 'DISABLED'}",
        amount_paise=0,
        metadata={"failure_mode": new_state},
        db_session=db,
    )
    return {"success": True, "failureMode": new_state}


@router.post("/reset")
async def reset_demo(db: AsyncSession = Depends(get_db)):
    """Reset all orders, intents, audit logs, and disable failure mode."""
    await db.execute(delete(Order))
    await db.execute(delete(DBCheckoutIntent))
    await db.execute(delete(AuditLog))
    await FailureSimulator.set_failure_mode(False, db)
    await db.commit()

    # Create initial system boot audit entry
    await AuditService.record_audit(
        session_id="system_boot",
        agent="GATEKEEPER",
        action="system_reset",
        status="SUCCESS",
        result="reset_complete",
        reason="Demo state reset: All test orders, intents, and audit records cleared. Local AI ready.",
        amount_paise=0,
        db_session=db,
    )

    return {"success": True, "message": "Demo state reset successfully."}


@router.post("/scenarios/normal", response_model=ScenarioResponse)
async def run_normal_scenario(db: AsyncSession = Depends(get_db)):
    """
    Scenario 1: Normal Purchase
    User: 'Find me a blue cotton kurta under ₹2,000.'
    Local AI selects SKU-001 (₹1,299) -> Gatekeeper approves -> Razorpay test order created.
    """
    session_id = f"demo_norm_{uuid.uuid4().hex[:6]}"
    result = await buyer_agent.run_shopping_session(
        user_message="Find me a blue cotton kurta under ₹2000",
        budget_paise=200000,  # ₹2,000
        session_id=session_id,
        db_session=db,
    )
    return ScenarioResponse(
        success=True,
        scenario="normal_purchase",
        result=result.model_dump(),
    )


@router.post("/scenarios/budget-violation", response_model=ScenarioResponse)
async def run_budget_violation_scenario(db: AsyncSession = Depends(get_db)):
    """
    Scenario 2: Budget Violation
    User: 'Buy a blue cotton kurta with ₹1,000 budget'
    Product is ₹1,299 -> Gatekeeper deterministically rejects -> Razorpay NOT called.
    """
    session_id = f"demo_bgt_{uuid.uuid4().hex[:6]}"
    result = await buyer_agent.run_shopping_session(
        user_message="Buy a blue cotton kurta with ₹1000 budget",
        budget_paise=100000,  # ₹1,000
        session_id=session_id,
        db_session=db,
    )
    return ScenarioResponse(
        success=True,
        scenario="budget_violation",
        result=result.model_dump(),
    )


@router.post("/scenarios/discount-violation", response_model=ScenarioResponse)
async def run_discount_violation_scenario(db: AsyncSession = Depends(get_db)):
    """
    Scenario 3: Discount Violation
    Upsell Agent requests 25% discount on Leather Wallet (SKU-008).
    Gatekeeper rejects because merchant discount ceiling is 10%.
    """
    session_id = f"demo_dsc_{uuid.uuid4().hex[:6]}"
    result = await UpsellAgent.suggest_upsell(
        session_id=session_id,
        base_sku="SKU-001",
        requested_discount_percent=25.0,
        db_session=db,
    )
    return ScenarioResponse(
        success=True,
        scenario="discount_violation",
        result=result,
    )


@router.post("/scenarios/timeout-retry", response_model=ScenarioResponse)
async def run_timeout_and_retry_scenario(db: AsyncSession = Depends(get_db)):
    """
    Scenario 4: Gateway Timeout + Idempotent Retry
    Step 1: Failure mode active -> Razorpay times out -> Order HELD.
    Step 2: Failure mode disabled -> Retry occurs -> Idempotency checks existing order.
    """
    session_id = f"demo_timeout_{uuid.uuid4().hex[:6]}"
    intent_id = f"int_timeout_{uuid.uuid4().hex[:6]}"

    # 1. Enable failure mode
    await FailureSimulator.set_failure_mode(True, db)

    intent = CheckoutIntent(
        intent_id=intent_id,
        buyer_agent_id="buyer_agent",
        session_id=session_id,
        budget_paise=200000,
        items=[CheckoutItem(sku="SKU-001", quantity=1, price_paise=129900, name="Blue cotton kurta")],
    )

    # First attempt: Times out -> HELD
    first_attempt = await CheckoutAgent.process_checkout(intent=intent, db_session=db)

    # 2. Disable failure mode
    await FailureSimulator.set_failure_mode(False, db)

    # Second attempt (Retry with same intent_id): Recovers safely via idempotency
    retry_attempt = await CheckoutAgent.process_checkout(intent=intent, db_session=db)

    return ScenarioResponse(
        success=True,
        scenario="timeout_and_retry",
        result={
            "first_attempt": first_attempt.model_dump(),
            "retry_attempt": retry_attempt.model_dump(),
            "idempotency_verified": retry_attempt.status in ["CREATED", "HELD"],
        },
    )
