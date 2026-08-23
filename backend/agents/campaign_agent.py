import uuid
from typing import Optional, Dict, Any, List
from sqlalchemy.ext.asyncio import AsyncSession
from backend.core.security import validate_agent_permission
from backend.services.audit_service import AuditService


APPROVED_TEMPLATES = {
    "1": "Your cart is waiting for you — complete your checkout today.",
    "2": "Your selected item is still available with free merchant returns.",
    "3": "Complete your order now to lock in current stock availability.",
}


class CampaignAgent:
    AGENT_ID = "campaign_agent"

    @classmethod
    async def trigger_recovery_campaign(
        cls,
        session_id: str,
        template_id: str = "1",
        db_session: Optional[AsyncSession] = None,
    ) -> Dict[str, Any]:
        """Send pre-approved campaign recovery message within merchant safety policy."""
        validate_agent_permission(cls.AGENT_ID, "send_campaign_template")

        template_text = APPROVED_TEMPLATES.get(str(template_id))
        if not template_text:
            await AuditService.record_audit(
                session_id=session_id,
                agent=cls.AGENT_ID,
                action="send_campaign_template",
                status="REJECTED",
                result="unapproved_template",
                reason=f"Template ID '{template_id}' is not on merchant whitelist",
                amount_paise=0,
                db_session=db_session,
            )
            return {
                "success": False,
                "error": "Template is not in approved merchant template whitelist",
            }

        await AuditService.record_audit(
            session_id=session_id,
            agent=cls.AGENT_ID,
            action="send_campaign_template",
            status="SUCCESS",
            result="campaign_sent",
            reason=f"Dispatched approved template #{template_id} to session {session_id}",
            amount_paise=0,
            metadata={"template_id": template_id, "text": template_text},
            db_session=db_session,
        )

        return {
            "success": True,
            "session_id": session_id,
            "template_id": template_id,
            "message": template_text,
            "status": "DISPATCHED",
        }
