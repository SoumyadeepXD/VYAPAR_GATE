import pytest
import pytest_asyncio
from httpx import AsyncClient, ASGITransport
from backend.main import app


@pytest.mark.asyncio
async def test_health_endpoint():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/health")
        assert res.status_code == 200
        data = res.json()
        assert data["status"] == "healthy"
        assert data["local_ai"] is True


@pytest.mark.asyncio
async def test_system_model_endpoint():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/api/system/model")
        assert res.status_code == 200
        data = res.json()
        assert data["local"] is True
        assert data["external_api"] is False
        assert "Qwen" in data["model"]


@pytest.mark.asyncio
async def test_catalog_endpoints():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # List all
        res = await client.get("/api/catalog")
        assert res.status_code == 200
        data = res.json()
        assert data["count"] == 10
        assert len(data["products"]) == 10

        # Get SKU
        res_sku = await client.get("/api/catalog/SKU-001")
        assert res_sku.status_code == 200
        assert res_sku.json()["sku"] == "SKU-001"
        assert res_sku.json()["price_paise"] == 129900


@pytest.mark.asyncio
async def test_buyer_chat_api():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.post(
            "/api/buyer/chat",
            json={"message": "Find me a blue cotton kurta under ₹2000", "budget_paise": 200000},
        )
        assert res.status_code == 200
        json_data = res.json()
        assert json_data["success"] is True
        assert json_data["data"]["product_selected"]["sku"] == "SKU-001"
        assert json_data["data"]["checkout_result"]["status"] == "CREATED"


@pytest.mark.asyncio
async def test_demo_scenarios_api():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Scenario 1: Normal
        res_norm = await client.post("/api/demo/scenarios/normal")
        assert res_norm.status_code == 200
        assert res_norm.json()["result"]["checkout_result"]["status"] == "CREATED"

        # Scenario 2: Budget Violation
        res_bgt = await client.post("/api/demo/scenarios/budget-violation")
        assert res_bgt.status_code == 200
        assert res_bgt.json()["result"]["checkout_result"]["status"] == "REJECTED"

        # Scenario 3: Discount Violation
        res_dsc = await client.post("/api/demo/scenarios/discount-violation")
        assert res_dsc.status_code == 200
        assert res_dsc.json()["result"]["gate_decision"]["result"] == "rejected"

        # Scenario 4: Timeout & Retry
        res_tm = await client.post("/api/demo/scenarios/timeout-retry")
        assert res_tm.status_code == 200
        assert res_tm.json()["result"]["first_attempt"]["status"] == "HELD"
        assert res_tm.json()["result"]["idempotency_verified"] is True

        # Audit Logs
        res_aud = await client.get("/api/audit")
        assert res_aud.status_code == 200
        assert len(res_aud.json()["data"]) > 0

        # Reset Demo
        res_rst = await client.post("/api/demo/reset")
        assert res_rst.status_code == 200
        assert res_rst.json()["success"] is True
