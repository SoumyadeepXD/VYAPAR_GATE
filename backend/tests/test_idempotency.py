import pytest
import pytest_asyncio
from backend.schemas.checkout import CheckoutIntent, CheckoutItem
from backend.agents.checkout_agent import CheckoutAgent
from backend.database.seed import seed_database
from backend.database.db import AsyncSessionLocal


@pytest_asyncio.fixture(autouse=True)
async def setup_db():
    await seed_database()


@pytest.mark.asyncio
async def test_idempotency_same_intent_no_duplicate_order():
    async with AsyncSessionLocal() as session:
        intent = CheckoutIntent(
            intent_id="int_idempotency_test_01",
            buyer_agent_id="buyer_agent",
            session_id="sess_idemp_01",
            budget_paise=200000,
            items=[CheckoutItem(sku="SKU-001", quantity=1, price_paise=129900, name="Blue cotton kurta")],
        )

        # 1st execution: Creates the order
        first_resp = await CheckoutAgent.process_checkout(intent, db_session=session)
        assert first_resp.status == "CREATED"
        rzp_id_1 = first_resp.razorpay_order_id

        # 2nd execution (same intent_id / replay): Must return the existing order idempotently
        second_resp = await CheckoutAgent.process_checkout(intent, db_session=session)
        assert second_resp.status == "CREATED"
        rzp_id_2 = second_resp.razorpay_order_id

        # Razorpay order ID must match (NO duplicate created)
        assert rzp_id_1 == rzp_id_2
