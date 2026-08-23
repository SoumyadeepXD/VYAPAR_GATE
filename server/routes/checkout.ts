import { Router } from "express";
import { CheckoutAgent } from "../../agents/checkout_agent.js";
import { prisma } from "../../database/client.js";

const router = Router();

// POST /api/checkout - Submit checkout intent
router.post("/", async (req, res) => {
  try {
    const result = await CheckoutAgent.processCheckout(req.body);

    if (result.status === "REJECTED") {
      return res.status(403).json(result);
    }
    if (result.status === "HELD") {
      return res.status(502).json(result);
    }

    res.status(200).json(result);
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/orders/:id - Fetch order details by ID
router.get("/orders/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const order = await prisma.order.findUnique({
      where: { id },
    });

    if (!order) {
      return res.status(404).json({ success: false, error: `Order '${id}' not found` });
    }

    res.json({
      success: true,
      data: {
        id: order.id,
        intent_id: order.intentId,
        session_id: order.sessionId,
        buyer_agent_id: order.buyerAgentId,
        razorpay_order_id: order.razorpayOrderId,
        amount_paise: order.amountPaise,
        currency: order.currency,
        status: order.status,
        receipt: order.receipt,
        items: JSON.parse(order.itemsJson),
        created_at: order.createdAt,
      },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
