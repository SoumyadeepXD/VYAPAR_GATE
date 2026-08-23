import { describe, it, expect, afterEach } from "vitest";
import { CheckoutAgent } from "../agents/checkout_agent.js";
import { FailureSimulator } from "../services/failure_simulator.js";
import { prisma } from "../database/client.js";

describe("Failure Scenario & HELD State Resilience", () => {
  afterEach(async () => {
    await FailureSimulator.setFailureMode(false);
  });

  it("should gracefully handle Razorpay timeout, store order as HELD, and protect retries", async () => {
    const intentId = `int_fail_sim_${Date.now()}`;
    const sessionId = `session_fail_sim_${Date.now()}`;

    // 1. Enable Failure Mode
    await FailureSimulator.setFailureMode(true);

    // 2. Submit checkout intent -> Gateway times out
    const timeoutResult = await CheckoutAgent.processCheckout({
      intent_id: intentId,
      buyer_agent_id: "agent_fail_test",
      session_id: sessionId,
      budget_paise: 200000,
      items: [{ sku: "SKU-001", qty: 1 }],
    });

    expect(timeoutResult.success).toBe(false);
    expect(timeoutResult.status).toBe("HELD");
    expect(timeoutResult.message).toContain("Order placed into HELD state");

    // 3. Verify order exists in DB with HELD status
    const heldOrder = await prisma.order.findUnique({
      where: { intentId },
    });
    expect(heldOrder).toBeDefined();
    expect(heldOrder?.status).toBe("HELD");

    // 4. Verify Audit Log recorded razorpay_timeout and HELD state
    const logs = await prisma.auditLog.findMany({
      where: { sessionId },
    });

    const timeoutLog = logs.find((l) => l.action === "razorpay_timeout");
    expect(timeoutLog).toBeDefined();
    expect(timeoutLog?.status).toBe("HELD");

    // 5. Disable failure mode (Gateway recovers)
    await FailureSimulator.setFailureMode(false);

    // 6. Retry checkout -> Detects existing HELD order, prevents duplicate
    const retryResult = await CheckoutAgent.processCheckout({
      intent_id: intentId,
      buyer_agent_id: "agent_fail_test",
      session_id: sessionId,
      budget_paise: 200000,
      items: [{ sku: "SKU-001", qty: 1 }],
    });

    expect(retryResult.success).toBe(true);
    expect(retryResult.status).toBe("EXISTING");

    // Assert total orders for this intent remains 1
    const count = await prisma.order.count({
      where: { intentId },
    });
    expect(count).toBe(1);
  });
});
