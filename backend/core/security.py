from typing import Set


class GatekeeperRejectedError(Exception):
    """Raised when deterministic Gatekeeper rejects a proposed action."""
    def __init__(self, message: str = "Gatekeeper rejected the proposed transaction"):
        self.message = message
        super().__init__(self.message)


class MerchantPolicyViolationError(Exception):
    """Raised when an action violates merchant policy constraints."""
    def __init__(self, message: str = "Action violates merchant policy"):
        self.message = message
        super().__init__(self.message)


class UnauthorizedAgentActionError(Exception):
    """Raised when an AI agent attempts an action beyond its permission boundary."""
    def __init__(self, message: str = "Agent is not authorized to perform this action"):
        self.message = message
        super().__init__(self.message)


# Explicit Agent Permission Boundaries
AGENT_PERMISSIONS: dict[str, Set[str]] = {
    "buyer_agent": {
        "search_catalog",
        "get_product",
        "create_checkout_intent",
        "get_checkout_status",
    },
    "catalog_agent": {
        "search_catalog",
        "get_product",
    },
    "checkout_agent": {
        "validate_intent",
        "call_gatekeeper",
        "create_order",
    },
    "upsell_agent": {
        "get_cart",
        "get_product",
        "suggest_product",
        "request_discount",
    },
    "campaign_agent": {
        "get_abandoned_carts",
        "send_campaign_template",
    },
}


def validate_agent_permission(agent_id: str, action: str) -> bool:
    """Deterministic permission check for an agent attempting an action."""
    allowed_actions = AGENT_PERMISSIONS.get(agent_id, set())
    if action not in allowed_actions:
        raise UnauthorizedAgentActionError(
            f"Agent '{agent_id}' is strictly forbidden from executing action '{action}'"
        )
    return True
