import json
import os
from sqlalchemy.future import select
from backend.database.db import AsyncSessionLocal, init_db
from backend.database.models import Product, DemoState


async def seed_database():
    """Seed initial catalog products and demo state into the SQLite database."""
    await init_db()

    catalog_path = os.path.join(os.path.dirname(__file__), "..", "data", "catalog.json")
    if not os.path.exists(catalog_path):
        catalog_path = os.path.join(os.path.dirname(__file__), "..", "..", "data", "catalog.json")

    with open(catalog_path, "r", encoding="utf-8") as f:
        catalog_data = json.load(f)

    async with AsyncSessionLocal() as session:
        # Check DemoState
        stmt = select(DemoState).where(DemoState.id == 1)
        result = await session.execute(stmt)
        demo_state = result.scalar_one_or_none()
        if not demo_state:
            session.add(DemoState(id=1, failure_mode=False))

        # Check Products
        for item in catalog_data:
            stmt = select(Product).where(Product.sku == item["sku"])
            result = await session.execute(stmt)
            existing = result.scalar_one_or_none()
            if not existing:
                product = Product(
                    sku=item["sku"],
                    name=item["name"],
                    description=item["description"],
                    price_paise=item["price_paise"],
                    currency=item.get("currency", "INR"),
                    stock=item["stock"],
                    max_qty_per_order=item.get("max_qty_per_order", 5),
                    policies=item.get("policies", {}),
                )
                session.add(product)
            else:
                # Update fields
                existing.name = item["name"]
                existing.description = item["description"]
                existing.price_paise = item["price_paise"]
                existing.stock = item["stock"]
                existing.max_qty_per_order = item.get("max_qty_per_order", 5)
                existing.policies = item.get("policies", {})

        await session.commit()
    print("✓ Database seeded successfully with 10 merchant catalog products.")


if __name__ == "__main__":
    import asyncio
    asyncio.run(seed_database())
