import { describe, it, expect, beforeEach } from "vitest";
import { CheckoutAgent } from "../agents/checkout_agent.js";
import { FailureSimulator } from "../services/failure_simulator.js";
import { prisma } from "../database/client.js";

describe("Idempotency Protection", () => {
  beforeEach(async () => {
    await FailureSimulator.setFailureMode(false);
  });

  it("should prevent duplicate order creation on identical intent retry", async () => {
    const intentId = `int_idempotent_${Date.now()}`;
    const sessionId = `session_idem_${Date.now()}`;

    const checkoutInput = {
      intent_id: intentId,
      buyer_agent_id: "agent_idem_buyer",
      session_id: sessionId,
      budget_paise: 200000,
      items: [{ sku: "SKU-001", qty: 1 }],
    };

    // First checkout attempt
    const firstResult = await CheckoutAgent.processCheckout(checkoutInput);
    expect(firstResult.success).toBe(true);
    expect(firstResult.status).toBe("CREATED");

    // Count orders in DB
    const initialOrderCount = await prisma.order.count({
      where: { intentId },
    });
    expect(initialOrderCount).toBe(1);

    // Duplicate retry attempt with exact same intentId
    const retryResult = await CheckoutAgent.processCheckout(checkoutInput);

    expect(retryResult.success).toBe(true);
    expect(retryResult.status).toBe("EXISTING");
    expect(retryResult.message).toContain("Existing order detected");

    // Assert DB order count remains EXACTLY 1
    const finalOrderCount = await prisma.order.count({
      where: { intentId },
    });
    expect(finalOrderCount).toBe(1);
  });
});
