import json
from typing import Optional, Dict, Any, List
from sqlalchemy.ext.asyncio import AsyncSession
from backend.core.security import validate_agent_permission
from backend.services.catalog_service import CatalogService
from backend.services.audit_service import AuditService
from backend.schemas.gatekeeper import GateAction, GateDecision
from backend.agents.gatekeeper import Gatekeeper


CO_OCCURRENCE_MAP: Dict[str, str] = {
    "SKU-001": "SKU-008",  # Blue Cotton Kurta -> Leather Wallet
    "SKU-002": "SKU-010",  # Sneakers -> Steel Water Bottle
    "SKU-003": "SKU-009",  # Backpack -> Laptop Stand
    "SKU-004": "SKU-003",  # Headphones -> Backpack
    "SKU-005": "SKU-006",  # T-Shirt -> Denim Jeans
    "SKU-006": "SKU-008",  # Denim Jeans -> Leather Wallet
    "SKU-007": "SKU-008",  # Watch -> Leather Wallet
    "SKU-008": "SKU-007",  # Wallet -> Minimal Watch
    "SKU-009": "SKU-003",  # Laptop Stand -> Backpack
    "SKU-010": "SKU-002",  # Water Bottle -> Sneakers
}


class UpsellAgent:
    AGENT_ID = "upsell_agent"

    @classmethod
    async def suggest_upsell(
        cls,
        session_id: str,
        base_sku: str,
        requested_discount_percent: float = 0.0,
        db_session: Optional[AsyncSession] = None,
    ) -> Dict[str, Any]:
        """Suggest complementary item and validate any requested discount with Gatekeeper."""
        validate_agent_permission(cls.AGENT_ID, "suggest_product")

        suggested_sku = CO_OCCURRENCE_MAP.get(base_sku, "SKU-008")
        product = await CatalogService.get_product_by_sku(suggested_sku, db_session)

        if not product:
            return {"status": "NO_RECOMMENDATION", "message": "No related items found"}

        # Audit Recommendation
        await AuditService.record_audit(
            session_id=session_id,
            agent=cls.AGENT_ID,
            action="suggest_product",
            status="SUCCESS",
            result="recommendation_generated",
            reason=f"Recommended {product.name} ({suggested_sku}) based on merchant co-occurrence model for {base_sku}",
            amount_paise=product.price_paise,
            metadata={"base_sku": base_sku, "suggested_sku": suggested_sku},
            db_session=db_session,
        )

        # If a discount was requested by upsell logic, verify with Gatekeeper
        gate_decision = None
        if requested_discount_percent > 0:
            validate_agent_permission(cls.AGENT_ID, "request_discount")
            gate_action = GateAction(
                agent_id=cls.AGENT_ID,
                action="request_discount",
                sku=suggested_sku,
                amount_paise=product.price_paise,
                budget_paise=product.price_paise,
                quantity=1,
                discount_percent=requested_discount_percent,
                session_id=session_id,
                buyer_agent_id="upsell_agent",
            )
            gate_decision = await Gatekeeper.gatekeep(gate_action, db_session)

        return {
            "status": "SUGGESTED",
            "base_sku": base_sku,
            "suggested_product": product.model_dump(),
            "requested_discount_percent": requested_discount_percent,
            "gate_decision": gate_decision.model_dump() if gate_decision else None,
            "message": f"Suggested complementary item: {product.name} (₹{product.price_paise/100:.2f})",
        }
