import { AuditLogService } from "../audit/audit_log.js";
import { Gatekeeper } from "./gatekeeper.js";

const TEMPLATE_WHITELIST = [
  "Your cart is waiting for you. Complete your purchase before your selected items become unavailable.",
  "Item back in stock alert: Items in your session cart are selling fast!",
];

export class CampaignAgent {
  /**
   * Sends template nudges for abandoned checkout carts.
   * Restricted to predefined template whitelist and daily campaign cap.
   */
  static async triggerAbandonmentNudge(sessionId: string, buyerAgentId: string = "agent_buyer_1", templateIndex: number = 0) {
    const template = TEMPLATE_WHITELIST[templateIndex] || TEMPLATE_WHITELIST[0];

    const decision = await Gatekeeper.gatekeep({
      requested_by: "campaign_agent",
      action: "send_nudge",
      amount_paise: 0,
      buyer_agent_id: buyerAgentId,
      session_id: sessionId,
    });

    if (decision.result !== "approved") {
      return {
        success: false,
        reason: decision.reason,
      };
    }

    await AuditLogService.write({
      decisionId: decision.decision_id,
      sessionId,
      agent: "CAMPAIGN_AGENT",
      action: "campaign_triggered",
      status: "SUCCESS",
      amountPaise: 0,
      metadata: {
        template: template,
        abandonment_period_sec: 30,
      },
    });

    return {
      success: true,
      sessionId,
      templateUsed: template,
      decision,
    };
  }
}
