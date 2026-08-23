import { prisma } from "../database/client.js";
import { AuditLogService } from "../audit/audit_log.js";
import { Gatekeeper } from "./gatekeeper.js";

const CO_OCCURRENCE_MAP: Record<string, string> = {
  "SKU-001": "SKU-008", // Kurta -> Leather Wallet
  "SKU-002": "SKU-003", // Sneakers -> Backpack
  "SKU-003": "SKU-010", // Backpack -> Water bottle
  "SKU-004": "SKU-009", // Headphones -> Laptop Stand
  "SKU-005": "SKU-006", // T-shirt -> Jeans
  "SKU-006": "SKU-002", // Jeans -> Sneakers
  "SKU-007": "SKU-008", // Watch -> Leather Wallet
  "SKU-008": "SKU-007", // Wallet -> Watch
  "SKU-009": "SKU-004", // Laptop Stand -> Headphones
  "SKU-010": "SKU-003", // Water Bottle -> Backpack
};

export class UpsellAgent {
  /**
   * Suggests complementary item based on cart co-occurrence.
   * Discounts must go through Gatekeeper authorization.
   */
  static async suggestUpsell(purchasedSku: string, requestedDiscountPercent: number = 0, sessionId: string = "session_default", buyerAgentId: string = "agent_buyer_1") {
    const suggestedSku = CO_OCCURRENCE_MAP[purchasedSku] || "SKU-008";

    const product = await prisma.product.findUnique({
      where: { sku: suggestedSku },
    });

    if (!product) return null;

    await AuditLogService.write({
      sessionId,
      agent: "UPSELL_AGENT",
      action: "upsell_suggested",
      status: "APPROVED",
      amountPaise: product.pricePaise,
      metadata: {
        purchased_sku: purchasedSku,
        suggested_sku: suggestedSku,
        product_name: product.name,
      },
    });

    let discountStatus = "NO_DISCOUNT_REQUESTED";
    let decision = null;

    if (requestedDiscountPercent > 0) {
      decision = await Gatekeeper.gatekeep({
        requested_by: "upsell_agent",
        action: "apply_discount",
        amount_paise: Math.round((product.pricePaise * requestedDiscountPercent) / 100),
        discount_percent: requestedDiscountPercent,
        buyer_agent_id: buyerAgentId,
        session_id: sessionId,
      });

      discountStatus = decision.result === "approved" ? "DISCOUNT_APPROVED" : "DISCOUNT_REJECTED";
    }

    return {
      purchased_sku: purchasedSku,
      suggested_product: {
        sku: product.sku,
        name: product.name,
        description: product.description,
        price_paise: product.pricePaise,
      },
      reason: "Frequently purchased together",
      requested_discount_percent: requestedDiscountPercent,
      discount_status: discountStatus,
      decision,
    };
  }
}
