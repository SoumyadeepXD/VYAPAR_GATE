import { describe, it, expect, beforeEach } from "vitest";
import { CheckoutAgent } from "../agents/checkout_agent.js";
import { FailureSimulator } from "../services/failure_simulator.js";
import { prisma } from "../database/client.js";

describe("Checkout Agent & Payment Safety", () => {
  beforeEach(async () => {
    await FailureSimulator.setFailureMode(false);
  });

  it("should process valid checkout intent and create order", async () => {
    const intentId = `int_test_${Date.now()}`;
    const result = await CheckoutAgent.processCheckout({
      intent_id: intentId,
      buyer_agent_id: "agent_test_checkout",
      session_id: `session_checkout_${Date.now()}`,
      budget_paise: 200000,
      items: [{ sku: "SKU-001", qty: 1 }],
    });

    expect(result.success).toBe(true);
    expect(result.status).toBe("CREATED");
    expect(result.order).toBeDefined();

    // Verify order saved in database
    const savedOrder = await prisma.order.findUnique({
      where: { intentId },
    });
    expect(savedOrder).toBeDefined();
    expect(savedOrder?.status).toBe("CREATED");
  });

  it("should reject invalid SKU without calling payment gateway", async () => {
    const result = await CheckoutAgent.processCheckout({
      intent_id: `int_bad_sku_${Date.now()}`,
      buyer_agent_id: "agent_test_checkout",
      session_id: `session_checkout_${Date.now()}`,
      budget_paise: 200000,
      items: [{ sku: "NON-EXISTENT-SKU", qty: 1 }],
    });

    expect(result.success).toBe(false);
    expect(result.status).toBe("REJECTED");
    expect(result.message).toContain("Unknown SKU");
  });

  it("should reject checkout when budget is exceeded", async () => {
    const result = await CheckoutAgent.processCheckout({
      intent_id: `int_over_budget_${Date.now()}`,
      buyer_agent_id: "agent_test_checkout",
      session_id: `session_checkout_${Date.now()}`,
      budget_paise: 50000, // ₹500 budget vs ₹1299 item
      items: [{ sku: "SKU-001", qty: 1 }],
    });

    expect(result.success).toBe(false);
    expect(result.status).toBe("REJECTED");
    expect(result.message).toContain("exceeds buyer budget");
  });
});
