import { Router } from "express";
import { FailureSimulator } from "../../services/failure_simulator.js";
import { prisma } from "../../database/client.js";
import { BuyerAgentSim } from "../../agents/buyer_agent_sim.js";
import { CheckoutAgent } from "../../agents/checkout_agent.js";
import { UpsellAgent } from "../../agents/upsell_agent.js";

const router = Router();

// GET /api/demo/status - Get failure mode status & merchant security rules
router.get("/status", async (_req, res) => {
  try {
    const failureMode = await FailureSimulator.isFailureModeActive();
    res.json({
      success: true,
      data: {
        failureMode,
        merchantRules: {
          sessionCapPaise: parseInt(process.env.SESSION_CAP_PAISE || "1000000", 10),
          velocityCapPaise: parseInt(process.env.VELOCITY_CAP_PAISE || "3000000", 10),
          discountCeilingPercent: parseFloat(process.env.DISCOUNT_CEILING_PERCENT || "10"),
          whitelistedSkusCount: 10,
        },
      },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/demo/failure-mode - Toggle failure simulator mode
router.post("/failure-mode", async (req, res) => {
  try {
    const { enabled } = req.body;
    const current = await FailureSimulator.isFailureModeActive();
    const target = typeof enabled === "boolean" ? enabled : !current;

    const updated = await FailureSimulator.setFailureMode(target);
    res.json({ success: true, failureMode: updated });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/demo/reset - Reset demo database & state
router.post("/reset", async (_req, res) => {
  try {
    await prisma.order.deleteMany({});
    await prisma.auditLog.deleteMany({});
    await prisma.checkoutIntent.deleteMany({});
    await FailureSimulator.setFailureMode(false);

    res.json({
      success: true,
      message: "Demo state, orders, and audit logs successfully reset.",
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Preset Demo Scenarios

// 1. Normal Purchase Scenario
router.post("/scenarios/normal", async (_req, res) => {
  try {
    await FailureSimulator.setFailureMode(false);
    const sessionId = `demo_normal_${Date.now()}`;
    const result = await BuyerAgentSim.handleBuyerChat(
      "Find me a blue cotton kurta under ₹2000",
      200000,
      sessionId
    );
    res.json({ success: true, scenario: "Normal Purchase", result });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 2. Budget Violation Scenario
router.post("/scenarios/budget-violation", async (_req, res) => {
  try {
    await FailureSimulator.setFailureMode(false);
    const sessionId = `demo_budget_${Date.now()}`;
    // Product price ₹1,299 vs Budget ₹1,000 (100000 paise)
    const result = await BuyerAgentSim.handleBuyerChat(
      "Buy a blue cotton kurta",
      100000, // ₹1,000 budget
      sessionId
    );
    res.json({ success: true, scenario: "Budget Violation", result });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 3. Discount Ceiling Violation Scenario
router.post("/scenarios/discount-violation", async (_req, res) => {
  try {
    const sessionId = `demo_discount_${Date.now()}`;
    const result = await UpsellAgent.suggestUpsell("SKU-001", 25, sessionId); // 25% discount requested vs 10% ceiling
    res.json({ success: true, scenario: "Discount Ceiling Violation", result });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 4. Timeout & Idempotent Retry Scenario
router.post("/scenarios/timeout", async (_req, res) => {
  try {
    const sessionId = `demo_timeout_${Date.now()}`;
    const intentId = `int_timeout_${Date.now()}`;

    // Step A: Enable failure mode (simulating gateway timeout)
    await FailureSimulator.setFailureMode(true);

    // Step B: Attempt first checkout -> Fails with timeout and enters HELD state
    const attempt1 = await CheckoutAgent.processCheckout({
      intent_id: intentId,
      buyer_agent_id: "agent_claude_buyer",
      session_id: sessionId,
      budget_paise: 200000,
      items: [{ sku: "SKU-001", qty: 1 }],
    });

    // Step C: Disable failure mode to simulate gateway recovery
    await FailureSimulator.setFailureMode(false);

    // Step D: Retry checkout with exact same intentId -> Idempotency check returns existing held order!
    const attempt2 = await CheckoutAgent.processCheckout({
      intent_id: intentId,
      buyer_agent_id: "agent_claude_buyer",
      session_id: sessionId,
      budget_paise: 200000,
      items: [{ sku: "SKU-001", qty: 1 }],
    });

    res.json({
      success: true,
      scenario: "Razorpay Timeout & Idempotent Retry",
      initial_attempt: attempt1,
      idempotent_retry_attempt: attempt2,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
