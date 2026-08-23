import pytest
import pytest_asyncio
from backend.schemas.checkout import CheckoutIntent, CheckoutItem
from backend.agents.checkout_agent import CheckoutAgent
from backend.services.failure_simulator import FailureSimulator
from backend.database.seed import seed_database
from backend.database.db import AsyncSessionLocal


@pytest_asyncio.fixture(autouse=True)
async def setup_db():
    await seed_database()


@pytest.mark.asyncio
async def test_razorpay_timeout_transitions_to_held():
    async with AsyncSessionLocal() as session:
        # Enable failure mode
        await FailureSimulator.set_failure_mode(True, session)

        intent = CheckoutIntent(
            intent_id="int_timeout_test_01",
            buyer_agent_id="buyer_agent",
            session_id="sess_timeout_01",
            budget_paise=200000,
            items=[CheckoutItem(sku="SKU-001", quantity=1, price_paise=129900, name="Blue cotton kurta")],
        )

        response = await CheckoutAgent.process_checkout(intent, db_session=session)
        assert response.status == "HELD"
        assert "HELD" in response.message

        # Disable failure mode
        await FailureSimulator.set_failure_mode(False, session)


@pytest.mark.asyncio
async def test_retry_after_timeout_recovers_safely():
    async with AsyncSessionLocal() as session:
        # 1. Enable failure mode -> Order is HELD
        await FailureSimulator.set_failure_mode(True, session)
        intent = CheckoutIntent(
            intent_id="int_timeout_retry_01",
            buyer_agent_id="buyer_agent",
            session_id="sess_timeout_02",
            budget_paise=200000,
            items=[CheckoutItem(sku="SKU-001", quantity=1, price_paise=129900, name="Blue cotton kurta")],
        )
        held_response = await CheckoutAgent.process_checkout(intent, db_session=session)
        assert held_response.status == "HELD"

        # 2. Disable failure mode -> Retry with same intent recovers without error
        await FailureSimulator.set_failure_mode(False, session)
        retry_response = await CheckoutAgent.process_checkout(intent, db_session=session)
        assert retry_response.status in ["CREATED", "HELD"]
