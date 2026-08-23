from typing import List, Dict, Any


BUYER_TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "search_catalog",
            "description": "Search the merchant catalog by keywords and price boundaries in paise.",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {"type": "string", "description": "Search terms (e.g. 'kurta', 'sneakers', 'backpack')"},
                    "max_price_paise": {"type": "integer", "description": "Maximum price in paise (e.g. 150000 for ₹1,500)"},
                    "min_price_paise": {"type": "integer", "description": "Minimum price in paise"},
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_product",
            "description": "Retrieve full product details, current stock, and max quantity per order for a specific SKU.",
            "parameters": {
                "type": "object",
                "properties": {
                    "sku": {"type": "string", "description": "Product SKU (e.g. 'SKU-001')"},
                },
                "required": ["sku"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "create_checkout_intent",
            "description": "Construct a bounded checkout intent for the selected product within user budget.",
            "parameters": {
                "type": "object",
                "properties": {
                    "sku": {"type": "string", "description": "Selected product SKU"},
                    "quantity": {"type": "integer", "description": "Quantity to purchase (default 1)"},
                    "budget_paise": {"type": "integer", "description": "User's stated maximum budget in paise"},
                    "session_id": {"type": "string", "description": "Active commerce session ID"},
                },
                "required": ["sku", "budget_paise"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_checkout_status",
            "description": "Inspect the status of a previously submitted checkout intent.",
            "parameters": {
                "type": "object",
                "properties": {
                    "intent_id": {"type": "string", "description": "Unique intent identifier"},
                },
                "required": ["intent_id"],
            },
        },
    },
]

CATALOG_TOOLS = [
    BUYER_TOOLS[0],  # search_catalog
    BUYER_TOOLS[1],  # get_product
]

UPSELL_TOOLS = [
    BUYER_TOOLS[1],  # get_product
    {
        "type": "function",
        "function": {
            "name": "suggest_product",
            "description": "Get merchant co-occurrence recommendations for a given SKU.",
            "parameters": {
                "type": "object",
                "properties": {
                    "base_sku": {"type": "string", "description": "Primary SKU purchased or in cart"},
                },
                "required": ["base_sku"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "request_discount",
            "description": "Request a merchant bundle discount percentage on an upsell recommendation.",
            "parameters": {
                "type": "object",
                "properties": {
                    "sku": {"type": "string", "description": "Target SKU for discount"},
                    "discount_percent": {"type": "number", "description": "Discount percentage requested (0 to 100)"},
                },
                "required": ["sku", "discount_percent"],
            },
        },
    },
]

CAMPAIGN_TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "get_abandoned_carts",
            "description": "Retrieve abandoned commerce sessions exceeding threshold minutes.",
            "parameters": {
                "type": "object",
                "properties": {
                    "threshold_minutes": {"type": "integer", "description": "Inactivity duration in minutes"},
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "send_campaign_template",
            "description": "Send a pre-approved merchant campaign notification template.",
            "parameters": {
                "type": "object",
                "properties": {
                    "template_id": {"type": "string", "description": "Approved template ID (1, 2, or 3)"},
                    "session_id": {"type": "string", "description": "Recipient session ID"},
                },
                "required": ["template_id", "session_id"],
            },
        },
    },
]
