import pytest
import pytest_asyncio
from sqlalchemy import delete
from backend.database.seed import seed_database
from backend.database.db import AsyncSessionLocal
from backend.database.models import Order, CheckoutIntent, AuditLog, DemoState
from backend.services.failure_simulator import FailureSimulator


@pytest_asyncio.fixture(autouse=True)
async def clean_db_per_test():
    """Reset database state and seed catalog before each test."""
    await seed_database()
    async with AsyncSessionLocal() as session:
        await session.execute(delete(Order))
        await session.execute(delete(CheckoutIntent))
        await session.execute(delete(AuditLog))
        await session.execute(delete(DemoState))
        session.add(DemoState(id=1, failure_mode=False))
        await session.commit()
    FailureSimulator._in_memory_failure_mode = False
    yield
    FailureSimulator._in_memory_failure_mode = False
