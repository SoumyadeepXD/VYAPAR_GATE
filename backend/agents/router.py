from typing import Dict, Any, Optional
from sqlalchemy.ext.asyncio import AsyncSession
from backend.core.security import validate_agent_permission, UnauthorizedAgentActionError
from backend.agents.buyer_agent import buyer_agent
from backend.agents.catalog_agent import CatalogAgent
from backend.agents.checkout_agent import CheckoutAgent
from backend.agents.upsell_agent import UpsellAgent
from backend.agents.campaign_agent import CampaignAgent
from backend.schemas.checkout import CheckoutIntent


class AgentRouter:
    """
    Central Agent Router with permission checking and request dispatching.
    """

    @classmethod
    async def dispatch(
        cls,
        target_agent: str,
        action: str,
        payload: Dict[str, Any],
        session_id: str,
        db_session: Optional[AsyncSession] = None,
    ) -> Dict[str, Any]:
        # Validate caller permission boundary
        validate_agent_permission(target_agent, action)

        if target_agent == "buyer_agent":
            user_msg = payload.get("message", "")
            budget = payload.get("budget_paise", 200000)
            res = await buyer_agent.run_shopping_session(
                user_message=user_msg,
                budget_paise=budget,
                session_id=session_id,
                db_session=db_session,
            )
            return res.model_dump()

        elif target_agent == "catalog_agent":
            if action == "search_catalog":
                products = await CatalogAgent.search(
                    session_id=session_id,
                    query=payload.get("query"),
                    max_price_paise=payload.get("max_price_paise"),
                    min_price_paise=payload.get("min_price_paise"),
                    db_session=db_session,
                )
                return {"products": [p.model_dump() for p in products], "count": len(products)}
            elif action == "get_product":
                product = await CatalogAgent.get_product(
                    session_id=session_id,
                    sku=payload.get("sku", ""),
                    db_session=db_session,
                )
                return {"product": product.model_dump() if product else None}

        elif target_agent == "checkout_agent":
            intent_data = payload.get("intent")
            discount = payload.get("discount_percent", 0.0)
            if isinstance(intent_data, dict):
                intent = CheckoutIntent.model_validate(intent_data)
            else:
                intent = intent_data
            res = await CheckoutAgent.process_checkout(
                intent=intent,
                discount_percent=discount,
                db_session=db_session,
            )
            return res.model_dump()

        elif target_agent == "upsell_agent":
            base_sku = payload.get("base_sku", "SKU-001")
            discount = payload.get("discount_percent", 0.0)
            return await UpsellAgent.suggest_upsell(
                session_id=session_id,
                base_sku=base_sku,
                requested_discount_percent=discount,
                db_session=db_session,
            )

        elif target_agent == "campaign_agent":
            template_id = payload.get("template_id", "1")
            return await CampaignAgent.trigger_recovery_campaign(
                session_id=session_id,
                template_id=template_id,
                db_session=db_session,
            )

        else:
            raise UnauthorizedAgentActionError(f"Unknown agent target: {target_agent}")


router = AgentRouter()
