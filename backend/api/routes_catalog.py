from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from backend.database.db import get_db
from backend.services.catalog_service import CatalogService
from backend.schemas.catalog import ProductSchema, CatalogSearchResponse

router = APIRouter(prefix="/api/catalog", tags=["Catalog"])


@router.get("", response_model=CatalogSearchResponse)
async def list_products(
    query: Optional[str] = Query(None, description="Search query keywords"),
    max_price_paise: Optional[int] = Query(None, description="Max price filter in paise"),
    min_price_paise: Optional[int] = Query(None, description="Min price filter in paise"),
    db: AsyncSession = Depends(get_db),
):
    """Retrieve catalog products with optional keyword and price filtering."""
    if query or max_price_paise is not None or min_price_paise is not None:
        products = await CatalogService.search_products(
            query=query,
            max_price_paise=max_price_paise,
            min_price_paise=min_price_paise,
            db_session=db,
        )
    else:
        products = await CatalogService.get_all_products(db_session=db)

    return CatalogSearchResponse(products=products, count=len(products))


@router.get("/{sku}", response_model=ProductSchema)
async def get_product(sku: str, db: AsyncSession = Depends(get_db)):
    """Retrieve a single product by SKU."""
    product = await CatalogService.get_product_by_sku(sku, db_session=db)
    if not product:
        raise HTTPException(status_code=404, detail=f"Product with SKU '{sku}' not found")
    return product
