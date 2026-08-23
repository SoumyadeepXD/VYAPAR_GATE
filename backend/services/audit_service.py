import uuid
import datetime
from typing import Optional, Dict, Any, List
from sqlalchemy import select, func, delete
from sqlalchemy.ext.asyncio import AsyncSession
from backend.database.db import AsyncSessionLocal
from backend.database.models import AuditLog
from backend.api.websocket import ws_manager


def get_utc_now():
    return datetime.datetime.now(datetime.timezone.utc)


class AuditService:
    @staticmethod
    async def record_audit(
        session_id: str,
        agent: str,
        action: str,
        status: str,
        amount_paise: int = 0,
        result: Optional[str] = None,
        reason: Optional[str] = None,
        decision_id: Optional[str] = None,
        metadata: Optional[Dict[str, Any]] = None,
        db_session: Optional[AsyncSession] = None,
    ) -> dict:
        """Append an immutable audit entry and broadcast via WebSocket."""
        entry_id = f"aud_{uuid.uuid4().hex[:12]}"
        now = get_utc_now()

        audit_entry = AuditLog(
            id=entry_id,
            decision_id=decision_id,
            session_id=session_id,
            agent=agent.upper(),
            action=action,
            status=status.upper(),
            result=result,
            reason=reason,
            amount_paise=amount_paise,
            metadata_json=metadata or {},
            timestamp=now,
        )

        # Persistence
        if db_session:
            db_session.add(audit_entry)
            await db_session.commit()
        else:
            async with AsyncSessionLocal() as session:
                session.add(audit_entry)
                await session.commit()

        entry_dict = {
            "id": entry_id,
            "decision_id": decision_id,
            "session_id": session_id,
            "agent": agent.upper(),
            "action": action,
            "status": status.upper(),
            "result": result,
            "reason": reason,
            "amount_paise": amount_paise,
            "metadata": metadata or {},
            "timestamp": now.isoformat(),
        }

        # Real-time WebSocket Broadcast
        await ws_manager.broadcast({
            "type": "AUDIT_ENTRY",
            "data": entry_dict,
        })

        return entry_dict

    @staticmethod
    async def get_recent_volume(
        buyer_agent_id: str,
        window_seconds: int = 600,
        db_session: Optional[AsyncSession] = None,
    ) -> int:
        """Calculate total paise approved/transacted for an agent in the last N seconds."""
        cutoff = get_utc_now() - datetime.timedelta(seconds=window_seconds)

        async def _query(s: AsyncSession) -> int:
            stmt = select(func.sum(AuditLog.amount_paise)).where(
                AuditLog.timestamp >= cutoff,
                AuditLog.status.in_(["APPROVED", "SUCCESS"]),
                AuditLog.action.in_(["create_order", "approve_checkout"]),
            )
            res = await s.execute(stmt)
            total = res.scalar() or 0
            return int(total)

        if db_session:
            return await _query(db_session)
        else:
            async with AsyncSessionLocal() as session:
                return await _query(session)

    @staticmethod
    async def get_all_logs(
        db_session: Optional[AsyncSession] = None,
        limit: int = 200,
    ) -> List[dict]:
        """Fetch audit logs ordered by newest first."""
        async def _query(s: AsyncSession) -> List[dict]:
            stmt = select(AuditLog).order_by(AuditLog.timestamp.desc()).limit(limit)
            res = await s.execute(stmt)
            logs = res.scalars().all()
            return [
                {
                    "id": l.id,
                    "decision_id": l.decision_id,
                    "session_id": l.session_id,
                    "agent": l.agent,
                    "action": l.action,
                    "status": l.status,
                    "result": l.result,
                    "reason": l.reason,
                    "amount_paise": l.amount_paise,
                    "metadata": l.metadata_json or {},
                    "timestamp": l.timestamp.isoformat() if hasattr(l.timestamp, "isoformat") else str(l.timestamp),
                }
                for l in logs
            ]

        if db_session:
            return await _query(db_session)
        else:
            async with AsyncSessionLocal() as session:
                return await _query(session)

    @staticmethod
    async def clear_logs(db_session: Optional[AsyncSession] = None):
        """Reset the audit log for demo reset."""
        async def _clear(s: AsyncSession):
            await s.execute(delete(AuditLog))
            await s.commit()

        if db_session:
            await _clear(db_session)
        else:
            async with AsyncSessionLocal() as session:
                await _clear(session)
