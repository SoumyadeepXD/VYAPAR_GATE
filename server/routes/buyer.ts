import { Router } from "express";
import { BuyerAgentSim } from "../../agents/buyer_agent_sim.js";

const router = Router();

// POST /api/buyer/chat - Interact with Simulated Claude AI Buyer Agent
router.post("/chat", async (req, res) => {
  try {
    const { message, budget_paise, session_id, buyer_agent_id } = req.body;

    if (!message) {
      return res.status(400).json({ success: false, error: "Missing required 'message' field" });
    }

    const response = await BuyerAgentSim.handleBuyerChat(
      message,
      budget_paise ? parseInt(budget_paise, 10) : 200000,
      session_id || `session_${Date.now()}`,
      buyer_agent_id || "agent_claude_buyer"
    );

    res.json({ success: true, data: response });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
