from typing import List, Optional
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from backend.database.db import AsyncSessionLocal
from backend.database.models import Product
from backend.schemas.catalog import ProductSchema


class CatalogService:
    @staticmethod
    async def get_all_products(db_session: Optional[AsyncSession] = None) -> List[ProductSchema]:
        """Fetch all products in the merchant catalog."""
        async def _fetch(s: AsyncSession):
            stmt = select(Product)
            res = await s.execute(stmt)
            products = res.scalars().all()
            return [ProductSchema.model_validate(p) for p in products]

        if db_session:
            return await _fetch(db_session)
        else:
            async with AsyncSessionLocal() as session:
                return await _fetch(session)

    @staticmethod
    async def get_product_by_sku(sku: str, db_session: Optional[AsyncSession] = None) -> Optional[ProductSchema]:
        """Fetch single product by SKU."""
        async def _fetch(s: AsyncSession):
            stmt = select(Product).where(Product.sku == sku)
            res = await s.execute(stmt)
            product = res.scalar_one_or_none()
            if product:
                return ProductSchema.model_validate(product)
            return None

        if db_session:
            return await _fetch(db_session)
        else:
            async with AsyncSessionLocal() as session:
                return await _fetch(session)

    @staticmethod
    async def search_products(
        query: Optional[str] = None,
        max_price_paise: Optional[int] = None,
        min_price_paise: Optional[int] = None,
        db_session: Optional[AsyncSession] = None,
    ) -> List[ProductSchema]:
        """Search products with fuzzy matching and price filter."""
        all_products = await CatalogService.get_all_products(db_session)
        results = []

        q_lower = query.lower().strip() if query else ""
        keywords = [k for k in q_lower.split() if len(k) > 2] if q_lower else []

        for p in all_products:
            # Price constraints
            if max_price_paise is not None and p.price_paise > max_price_paise:
                continue
            if min_price_paise is not None and p.price_paise < min_price_paise:
                continue

            # Query keyword search
            if q_lower:
                name_desc = f"{p.name} {p.description} {p.sku}".lower()
                # Direct substring or keyword match
                if q_lower in name_desc or any(k in name_desc for k in keywords):
                    results.append(p)
            else:
                results.append(p)

        return results

    @staticmethod
    async def get_whitelisted_skus(db_session: Optional[AsyncSession] = None) -> List[str]:
        """Return list of valid merchant SKUs for Gatekeeper whitelist check."""
        products = await CatalogService.get_all_products(db_session)
        return [p.sku for p in products]
