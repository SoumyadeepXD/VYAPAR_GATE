import pytest
import pytest_asyncio
from backend.core.config import settings
from backend.schemas.gatekeeper import GateAction
from backend.agents.gatekeeper import Gatekeeper
from backend.database.seed import seed_database
from backend.database.db import AsyncSessionLocal


@pytest_asyncio.fixture(autouse=True)
async def setup_db():
    await seed_database()


@pytest.mark.asyncio
async def test_gatekeeper_valid_transaction():
    async with AsyncSessionLocal() as session:
        action = GateAction(
            agent_id="checkout_agent",
            action="create_order",
            sku="SKU-001",
            amount_paise=129900,  # ₹1,299
            budget_paise=200000,  # ₹2,000
            quantity=1,
            discount_percent=0.0,
            session_id="test_sess_01",
        )
        decision = await Gatekeeper.gatekeep(action, session)
        assert decision.result == "approved"
        assert decision.checks["sku_whitelisted"] is True
        assert decision.checks["within_session_cap"] is True
        assert decision.checks["within_budget"] is True
        assert decision.checks["agent_permitted"] is True


@pytest.mark.asyncio
async def test_gatekeeper_blocked_sku():
    async with AsyncSessionLocal() as session:
        action = GateAction(
            agent_id="checkout_agent",
            action="create_order",
            sku="SKU-UNAPPROVED-999",
            amount_paise=50000,
            budget_paise=200000,
            quantity=1,
            session_id="test_sess_02",
        )
        decision = await Gatekeeper.gatekeep(action, session)
        assert decision.result == "rejected"
        assert decision.checks["sku_whitelisted"] is False
        assert "not in merchant whitelist" in decision.reason


@pytest.mark.asyncio
async def test_gatekeeper_budget_violation():
    async with AsyncSessionLocal() as session:
        action = GateAction(
            agent_id="checkout_agent",
            action="create_order",
            sku="SKU-001",
            amount_paise=129900,  # ₹1,299
            budget_paise=100000,  # ₹1,000 (User budget is lower than item price)
            quantity=1,
            session_id="test_sess_03",
        )
        decision = await Gatekeeper.gatekeep(action, session)
        assert decision.result == "rejected"
        assert decision.checks["within_budget"] is False
        assert "exceeds buyer budget" in decision.reason


@pytest.mark.asyncio
async def test_gatekeeper_session_cap_violation():
    async with AsyncSessionLocal() as session:
        action = GateAction(
            agent_id="checkout_agent",
            action="create_order",
            sku="SKU-001",
            amount_paise=1500000,  # ₹15,000 (Exceeds ₹10,000 session cap)
            budget_paise=2000000,
            quantity=1,
            session_id="test_sess_04",
        )
        decision = await Gatekeeper.gatekeep(action, session)
        assert decision.result == "rejected"
        assert decision.checks["within_session_cap"] is False
        assert "exceeds merchant session cap" in decision.reason


@pytest.mark.asyncio
async def test_gatekeeper_discount_violation():
    async with AsyncSessionLocal() as session:
        action = GateAction(
            agent_id="upsell_agent",
            action="request_discount",
            sku="SKU-008",
            amount_paise=79900,
            budget_paise=100000,
            quantity=1,
            discount_percent=25.0,  # 25% discount requested (ceiling is 10%)
            session_id="test_sess_05",
        )
        decision = await Gatekeeper.gatekeep(action, session)
        assert decision.result == "rejected"
        assert decision.checks["within_discount_ceiling"] is False
        assert "exceeds merchant ceiling" in decision.reason
