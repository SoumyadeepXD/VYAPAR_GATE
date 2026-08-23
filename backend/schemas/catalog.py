from typing import Optional, Dict, Any, List
from pydantic import BaseModel, Field, ConfigDict


class ProductPolicySchema(BaseModel):
    returnable: bool = True
    return_window_days: int = 7


class ProductSchema(BaseModel):
    sku: str
    name: str
    description: str
    price_paise: int = Field(..., description="Integer paise only (e.g. 129900 = ₹1299)")
    currency: str = "INR"
    stock: int
    max_qty_per_order: int = 5
    policies: Optional[Dict[str, Any]] = None

    model_config = ConfigDict(from_attributes=True)


class CatalogSearchRequest(BaseModel):
    query: Optional[str] = None
    max_price_paise: Optional[int] = None
    min_price_paise: Optional[int] = None
    category: Optional[str] = None


class CatalogSearchResponse(BaseModel):
    products: List[ProductSchema]
    count: int
