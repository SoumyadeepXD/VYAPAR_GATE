import { CatalogAgent } from "./catalog_agent.js";
import { CheckoutAgent } from "./checkout_agent.js";
import { UpsellAgent } from "./upsell_agent.js";
import { CampaignAgent } from "./campaign_agent.js";
import { AgentResponse } from "../types/agent.js";

export interface RouterPayload {
  type: "catalog_search" | "catalog_get" | "checkout" | "upsell" | "campaign";
  payload: Record<string, unknown>;
}

export class AgentRouter {
  /**
   * Public Router & Orchestrator.
   * Receives incoming agent requests and dispatches them to bounded agents.
   * Arbitrary direct calls to internal payment/database functions are prohibited.
   */
  static async route(request: RouterPayload): Promise<AgentResponse> {
    const { type, payload } = request;
    const sessionId = (payload.session_id as string) || "session_default";

    try {
      switch (type) {
        case "catalog_search": {
          const query = payload.query as string | undefined;
          const maxPrice = payload.max_price_paise as number | undefined;
          const products = await CatalogAgent.searchCatalog(query, maxPrice, sessionId);
          return {
            success: true,
            agent: "CATALOG_AGENT",
            action: "catalog_search",
            data: products,
          };
        }

        case "catalog_get": {
          const sku = payload.sku as string;
          const product = await CatalogAgent.getProductBySku(sku, sessionId);
          return {
            success: !!product,
            agent: "CATALOG_AGENT",
            action: "catalog_get",
            data: product,
            error: product ? undefined : `SKU '${sku}' not found`,
          };
        }

        case "checkout": {
          const result = await CheckoutAgent.processCheckout(payload);
          return {
            success: result.success,
            agent: "CHECKOUT_AGENT",
            action: "checkout",
            data: result.order || result,
            decision: result.decision,
            error: result.success ? undefined : result.message,
          };
        }

        case "upsell": {
          const sku = payload.sku as string;
          const discount = (payload.discount_percent as number) || 0;
          const result = await UpsellAgent.suggestUpsell(sku, discount, sessionId);
          return {
            success: true,
            agent: "UPSELL_AGENT",
            action: "suggest_upsell",
            data: result,
            decision: result?.decision,
          };
        }

        case "campaign": {
          const result = await CampaignAgent.triggerAbandonmentNudge(sessionId);
          return {
            success: result.success,
            agent: "CAMPAIGN_AGENT",
            action: "trigger_nudge",
            data: result,
            decision: result.decision,
          };
        }

        default:
          return {
            success: false,
            agent: "ROUTER",
            action: "route",
            error: `Unknown request type '${type}'`,
          };
      }
    } catch (error: any) {
      return {
        success: false,
        agent: "ROUTER",
        action: type,
        error: error.message || "Internal server routing error",
      };
    }
  }
}
