import pytest
import pytest_asyncio
from backend.ai.llm_client import (
    LocalRuleBasedLLM,
    MockLocalLLM,
    LLMResponse,
    ToolCall,
)
from backend.agents.buyer_agent import BuyerAgent
from backend.database.seed import seed_database
from backend.database.db import AsyncSessionLocal


@pytest_asyncio.fixture(autouse=True)
async def setup_db():
    await seed_database()


@pytest.mark.asyncio
async def test_mock_local_llm_generation():
    custom_resp = LLMResponse(
        content="Searching catalog for kurta",
        tool_calls=[
            ToolCall(
                id="tc_01",
                name="search_catalog",
                arguments={"query": "kurta", "max_price_paise": 150000},
            )
        ],
        model="Mock/Qwen3-8B",
        local=True,
    )
    mock_llm = MockLocalLLM(custom_resp)
    resp = await mock_llm.generate([{"role": "user", "content": "Find kurta"}])
    assert resp.local is True
    assert resp.model == "Mock/Qwen3-8B"
    assert len(resp.tool_calls) == 1
    assert resp.tool_calls[0].name == "search_catalog"


@pytest.mark.asyncio
async def test_buyer_agent_shopping_session_offline():
    async with AsyncSessionLocal() as session:
        agent = BuyerAgent(llm=LocalRuleBasedLLM("Qwen/Qwen3-8B"))
        result = await agent.run_shopping_session(
            user_message="Find me a blue cotton kurta under ₹2000",
            budget_paise=200000,
            session_id="test_buyer_sess_01",
            db_session=session,
        )
        assert result.local is True
        assert result.agent == "buyer_agent"
        assert result.product_selected is not None
        assert result.product_selected.sku == "SKU-001"
        assert result.checkout_result is not None
        assert result.checkout_result.status == "CREATED"
        assert len(result.thought_process) > 0
