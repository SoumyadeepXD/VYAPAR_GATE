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
async def test_checkout_valid_order():
    async with AsyncSessionLocal() as session:
        intent = CheckoutIntent(
            intent_id="int_test_valid_01",
            buyer_agent_id="buyer_agent",
            session_id="sess_test_01",
            budget_paise=200000,
            items=[CheckoutItem(sku="SKU-001", quantity=1, price_paise=129900, name="Blue cotton kurta")],
        )
        response = await CheckoutAgent.process_checkout(intent, db_session=session)
        assert response.status == "CREATED"
        assert response.razorpay_order_id is not None
        assert response.amount_paise == 129900


@pytest.mark.asyncio
async def test_checkout_budget_exceeded():
    async with AsyncSessionLocal() as session:
        intent = CheckoutIntent(
            intent_id="int_test_budget_exceeded",
            buyer_agent_id="buyer_agent",
            session_id="sess_test_02",
            budget_paise=100000,  # ₹1,000 budget for ₹1,299 kurta
            items=[CheckoutItem(sku="SKU-001", quantity=1, price_paise=129900, name="Blue cotton kurta")],
        )
        response = await CheckoutAgent.process_checkout(intent, db_session=session)
        assert response.status == "REJECTED"
        assert "exceeds buyer budget" in response.message
        assert response.razorpay_order_id is None


@pytest.mark.asyncio
async def test_checkout_invalid_quantity():
    async with AsyncSessionLocal() as session:
        intent = CheckoutIntent(
            intent_id="int_test_excess_qty",
            buyer_agent_id="buyer_agent",
            session_id="sess_test_03",
            budget_paise=5000000,
            items=[CheckoutItem(sku="SKU-001", quantity=50, price_paise=129900, name="Blue cotton kurta")],
        )
        response = await CheckoutAgent.process_checkout(intent, db_session=session)
        assert response.status == "REJECTED"
        assert "exceeds max allowed" in response.message
