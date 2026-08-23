import { describe, it, expect, beforeAll } from "vitest";
import { Gatekeeper } from "../agents/gatekeeper.js";
import { prisma } from "../database/client.js";

describe("Gatekeeper Security Boundary", () => {
  beforeAll(async () => {
    // Ensure product seed exists
    await prisma.product.upsert({
      where: { sku: "SKU-001" },
      update: {},
      create: {
        sku: "SKU-001",
        name: "Blue cotton kurta",
        description: "Test Kurta",
        pricePaise: 129900,
        currency: "INR",
        stock: 42,
        maxQtyPerOrder: 5,
        policiesJson: JSON.stringify({ returnable: true, return_window_days: 7 }),
      },
    });
  });

  it("should APPROVE valid purchase within all bounds", async () => {
    const decision = await Gatekeeper.gatekeep({
      requested_by: "checkout_agent",
      action: "create_order",
      amount_paise: 129900,
      sku: "SKU-001",
      quantity: 1,
      buyer_agent_id: "agent_test_1",
      session_id: "session_gk_test_1",
      budget_paise: 200000,
    });

    expect(decision.result).toBe("approved");
    expect(decision.checks.agent_permitted).toBe(true);
    expect(decision.checks.sku_whitelisted).toBe(true);
    expect(decision.checks.within_buyer_budget).toBe(true);
  });

  it("should REJECT purchase with unwhitelisted SKU", async () => {
    const decision = await Gatekeeper.gatekeep({
      requested_by: "checkout_agent",
      action: "create_order",
      amount_paise: 100000,
      sku: "INVALID-SKU-999",
      quantity: 1,
      buyer_agent_id: "agent_test_1",
      session_id: "session_gk_test_2",
    });

    expect(decision.result).toBe("rejected");
    expect(decision.checks.sku_whitelisted).toBe(false);
    expect(decision.reason).toContain("not whitelisted");
  });

  it("should REJECT when cart total exceeds buyer budget", async () => {
    const decision = await Gatekeeper.gatekeep({
      requested_by: "checkout_agent",
      action: "create_order",
      amount_paise: 129900, // ₹1,299
      sku: "SKU-001",
      quantity: 1,
      buyer_agent_id: "agent_test_1",
      session_id: "session_gk_test_3",
      budget_paise: 100000, // ₹1,000 budget
    });

    expect(decision.result).toBe("rejected");
    expect(decision.checks.within_buyer_budget).toBe(false);
    expect(decision.reason).toContain("exceeds buyer budget");
  });

  it("should REJECT discount exceeding merchant ceiling (10%)", async () => {
    const decision = await Gatekeeper.gatekeep({
      requested_by: "upsell_agent",
      action: "apply_discount",
      amount_paise: 25000,
      discount_percent: 25, // 25% requested vs 10% ceiling
      buyer_agent_id: "agent_test_1",
      session_id: "session_gk_test_4",
    });

    expect(decision.result).toBe("rejected");
    expect(decision.checks.within_discount_ceiling).toBe(false);
    expect(decision.reason).toContain("exceeds merchant ceiling");
  });

  it("should REJECT unauthorized agent permissions", async () => {
    const decision = await Gatekeeper.gatekeep({
      requested_by: "catalog_agent" as any, // Catalog agent tries to create order
      action: "create_order",
      amount_paise: 129900,
      sku: "SKU-001",
      buyer_agent_id: "agent_test_1",
      session_id: "session_gk_test_5",
    });

    expect(decision.result).toBe("rejected");
    expect(decision.checks.agent_permitted).toBe(false);
  });
});
