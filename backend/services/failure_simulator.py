import asyncio
from typing import Optional
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from backend.database.db import AsyncSessionLocal
from backend.database.models import DemoState
from backend.core.config import settings


class GatewayTimeoutError(Exception):
    """Simulated Razorpay gateway timeout error."""
    pass


class FailureSimulator:
    _in_memory_failure_mode: bool = False

    @classmethod
    async def is_failure_mode_active(cls, db_session: Optional[AsyncSession] = None) -> bool:
        """Check if Razorpay failure simulation is active."""
        async def _check(s: AsyncSession) -> bool:
            stmt = select(DemoState).where(DemoState.id == 1)
            res = await s.execute(stmt)
            state = res.scalar_one_or_none()
            if state:
                return state.failure_mode
            return cls._in_memory_failure_mode

        try:
            if db_session:
                return await _check(db_session)
            else:
                async with AsyncSessionLocal() as session:
                    return await _check(session)
        except Exception:
            return cls._in_memory_failure_mode

    @classmethod
    async def set_failure_mode(cls, enabled: bool, db_session: Optional[AsyncSession] = None) -> bool:
        """Enable or disable simulated gateway failure mode."""
        cls._in_memory_failure_mode = enabled

        async def _update(s: AsyncSession):
            stmt = select(DemoState).where(DemoState.id == 1)
            res = await s.execute(stmt)
            state = res.scalar_one_or_none()
            if not state:
                state = DemoState(id=1, failure_mode=enabled)
                s.add(state)
            else:
                state.failure_mode = enabled
            await s.commit()

        try:
            if db_session:
                await _update(db_session)
            else:
                async with AsyncSessionLocal() as session:
                    await _update(session)
        except Exception:
            pass

        return enabled

    @classmethod
    async def maybe_simulate_timeout(cls, db_session: Optional[AsyncSession] = None):
        """Simulate artificial gateway delay and timeout if failure mode is active."""
        is_active = await cls.is_failure_mode_active(db_session)
        if is_active:
            # Artificial timeout simulation
            await asyncio.sleep(1.0)
            raise GatewayTimeoutError("Gateway timeout: Razorpay did not respond within configured timeout threshold")
