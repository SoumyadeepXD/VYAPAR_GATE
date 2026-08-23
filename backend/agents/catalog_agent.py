from typing import Optional, List, Dict, Any
from sqlalchemy.ext.asyncio import AsyncSession
from backend.core.security import validate_agent_permission
from backend.services.catalog_service import CatalogService
from backend.services.audit_service import AuditService
from backend.schemas.catalog import ProductSchema


class CatalogAgent:
    AGENT_ID = "catalog_agent"

    @classmethod
    async def search(
        cls,
        session_id: str,
        query: Optional[str] = None,
        max_price_paise: Optional[int] = None,
        min_price_paise: Optional[int] = None,
        db_session: Optional[AsyncSession] = None,
    ) -> List[ProductSchema]:
        """Search products within read-only permission boundary."""
        validate_agent_permission(cls.AGENT_ID, "search_catalog")

        products = await CatalogService.search_products(
            query=query,
            max_price_paise=max_price_paise,
            min_price_paise=min_price_paise,
            db_session=db_session,
        )

        await AuditService.record_audit(
            session_id=session_id,
            agent=cls.AGENT_ID,
            action="catalog_search",
            status="SUCCESS",
            result="matches_found",
            reason=f"Found {len(products)} matching merchant products for query '{query or '*'}'",
            amount_paise=0,
            metadata={"query": query, "max_price_paise": max_price_paise, "count": len(products)},
            db_session=db_session,
        )

        return products

    @classmethod
    async def get_product(
        cls,
        session_id: str,
        sku: str,
        db_session: Optional[AsyncSession] = None,
    ) -> Optional[ProductSchema]:
        """Retrieve single product by SKU."""
        validate_agent_permission(cls.AGENT_ID, "get_product")
        product = await CatalogService.get_product_by_sku(sku, db_session)

        if product:
            await AuditService.record_audit(
                session_id=session_id,
                agent=cls.AGENT_ID,
                action="get_product",
                status="SUCCESS",
                result="product_retrieved",
                reason=f"Retrieved SKU '{sku}': {product.name}",
                amount_paise=product.price_paise,
                metadata={"sku": sku, "stock": product.stock},
                db_session=db_session,
            )
        return product
