import uuid
import datetime
from typing import Optional, Dict, Any, List
from sqlalchemy.ext.asyncio import AsyncSession
from backend.core.config import settings
from backend.core.security import AGENT_PERMISSIONS
from backend.schemas.gatekeeper import GateAction, GateDecision
from backend.services.audit_service import AuditService
from backend.services.catalog_service import CatalogService


class Gatekeeper:
    """
    100% DETERMINISTIC GATEKEEPER POLICY ENGINE.
    NO LLM. NO PROMPTS. NO PROBABILISTIC LOGIC.
    The Gatekeeper decides with absolute authority whether an action is permitted.
    """

    @classmethod
    async def gatekeep(
        cls,
        action: GateAction,
        db_session: Optional[AsyncSession] = None,
    ) -> GateDecision:
        decision_id = f"gk_{uuid.uuid4().hex[:10]}"
        now_str = datetime.datetime.now(datetime.timezone.utc).isoformat()

        # 1. Fetch whitelisted SKUs & Product details
        whitelisted_skus = await CatalogService.get_whitelisted_skus(db_session)
        product = await CatalogService.get_product_by_sku(action.sku, db_session) if action.sku else None

        # 2. Fetch velocity (recent 10-minute volume)
        recent_volume = await AuditService.get_recent_volume(
            buyer_agent_id=action.buyer_agent_id,
            window_seconds=settings.VELOCITY_WINDOW_SECONDS,
            db_session=db_session,
        )

        # 3. Deterministic Policy Checks
        checks: Dict[str, bool] = {}

        # Permission check
        allowed_actions = AGENT_PERMISSIONS.get(action.agent_id, set())
        checks["agent_permitted"] = action.action in allowed_actions

        # SKU Whitelist Check
        if action.sku:
            checks["sku_whitelisted"] = action.sku in whitelisted_skus
        else:
            checks["sku_whitelisted"] = True

        # Session Cap Check (₹10,000)
        checks["within_session_cap"] = action.amount_paise <= settings.SESSION_CAP_PAISE

        # Velocity Cap Check (₹30,000 / 10m)
        projected_volume = recent_volume + action.amount_paise
        checks["within_velocity_limit"] = projected_volume <= settings.VELOCITY_CAP_PAISE

        # Product Max Quantity & Stock Checks
        if product:
            checks["within_max_quantity"] = action.quantity <= product.max_qty_per_order
            checks["within_stock"] = action.quantity <= product.stock
        else:
            checks["within_max_quantity"] = action.quantity <= 10
            checks["within_stock"] = True

        # Budget Check
        if action.budget_paise > 0 and action.amount_paise > 0:
            checks["within_budget"] = action.amount_paise <= action.budget_paise
        else:
            checks["within_budget"] = True

        # Discount Ceiling Check (10% max)
        discount_req = action.discount_percent or 0.0
        checks["within_discount_ceiling"] = discount_req <= settings.DISCOUNT_CEILING_PERCENT

        # 4. Synthesize Deterministic Decision
        approved = all(checks.values())
        result_status = "approved" if approved else "rejected"

        # Determine Reason
        if approved:
            reason = "Within all configured merchant bounds and safety parameters"
        else:
            failed_reasons = []
            if not checks.get("agent_permitted"):
                failed_reasons.append(f"Agent '{action.agent_id}' lacks permission for '{action.action}'")
            if not checks.get("sku_whitelisted"):
                failed_reasons.append(f"SKU '{action.sku}' is not in merchant whitelist")
            if not checks.get("within_session_cap"):
                failed_reasons.append(
                    f"Amount ₹{action.amount_paise/100:.2f} exceeds merchant session cap of ₹{settings.SESSION_CAP_PAISE/100:.2f}"
                )
            if not checks.get("within_velocity_limit"):
                failed_reasons.append(
                    f"Projected 10-minute volume ₹{projected_volume/100:.2f} exceeds velocity limit of ₹{settings.VELOCITY_CAP_PAISE/100:.2f}"
                )
            if not checks.get("within_max_quantity"):
                max_q = product.max_qty_per_order if product else 5
                failed_reasons.append(f"Quantity {action.quantity} exceeds max allowed ({max_q})")
            if not checks.get("within_stock"):
                st = product.stock if product else 0
                failed_reasons.append(f"Quantity {action.quantity} exceeds current merchant stock ({st})")
            if not checks.get("within_budget"):
                failed_reasons.append(
                    f"Cart total ₹{action.amount_paise/100:.2f} exceeds buyer budget ₹{action.budget_paise/100:.2f}"
                )
            if not checks.get("within_discount_ceiling"):
                failed_reasons.append(
                    f"Requested discount {discount_req}% exceeds merchant ceiling of {settings.DISCOUNT_CEILING_PERCENT}%"
                )
            reason = "; ".join(failed_reasons)

        decision = GateDecision(
            decision_id=decision_id,
            requested_by=action.agent_id,
            action=action.action,
            amount_paise=action.amount_paise,
            checks=checks,
            result=result_status,
            reason=reason,
            timestamp=now_str,
        )

        # 5. Append to Immutable Audit Trail
        await AuditService.record_audit(
            session_id=action.session_id,
            agent="GATEKEEPER",
            action=action.action,
            status="APPROVED" if approved else "REJECTED",
            result=result_status,
            reason=reason,
            decision_id=decision_id,
            amount_paise=action.amount_paise,
            metadata={"checks": checks, "sku": action.sku, "budget_paise": action.budget_paise},
            db_session=db_session,
        )

        return decision
