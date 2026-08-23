from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from backend.database.db import get_db
from backend.services.audit_service import AuditService
from backend.schemas.audit import AuditLogListResponse, AuditLogSchema

router = APIRouter(prefix="/api/audit", tags=["Audit Log"])


@router.get("", response_model=AuditLogListResponse)
async def get_audit_logs(
    limit: int = Query(200, ge=1, le=500),
    db: AsyncSession = Depends(get_db),
):
    """Retrieve immutable audit trail entries."""
    logs = await AuditService.get_all_logs(db_session=db, limit=limit)
    return AuditLogListResponse(
        success=True,
        data=[AuditLogSchema(**l) for l in logs],
    )
