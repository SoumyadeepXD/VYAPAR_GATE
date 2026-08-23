import dotenv from "dotenv";
import { prisma } from "../database/client.js";
import { AuditLogService } from "../audit/audit_log.js";
import { GateAction, GateChecks, GateDecision } from "../types/gatekeeper.js";
import { AgentPermission } from "../types/agent.js";

dotenv.config();

// Default values as defined in specification
const SESSION_CAP_PAISE = parseInt(process.env.SESSION_CAP_PAISE || "1000000", 10); // ₹10,000
const VELOCITY_CAP_PAISE = parseInt(process.env.VELOCITY_CAP_PAISE || "3000000", 10); // ₹30,000 / 10m
const DISCOUNT_CEILING_PERCENT = parseFloat(process.env.DISCOUNT_CEILING_PERCENT || "10"); // 10%

const AGENT_PERMISSIONS_MAP: Record<string, AgentPermission[]> = {
  catalog_agent: ["catalog.read"],
  checkout_agent: ["checkout.request"],
  upsell_agent: ["upsell.suggest"],
  campaign_agent: ["campaign.send"],
  buyer_agent: ["catalog.read", "checkout.request"],
};

export class Gatekeeper {
  /**
   * Deterministic security boundary between AI agents and merchant/payment infrastructure.
   * NO LLMs used. Evaluates strict Boolean policy matrix.
   */
  static async gatekeep(action: GateAction): Promise<GateDecision> {
    const decisionId = `gk_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const timestamp = new Date().toISOString();

    // 1. Agent Permission Check
    const agentPerms = AGENT_PERMISSIONS_MAP[action.requested_by] || [];
    let isAgentPermitted = false;
    if (action.action === "catalog_read" && agentPerms.includes("catalog.read")) {
      isAgentPermitted = true;
    } else if (action.action === "create_order" && agentPerms.includes("checkout.request")) {
      isAgentPermitted = true;
    } else if (action.action === "apply_discount" && (agentPerms.includes("upsell.suggest") || agentPerms.includes("checkout.request"))) {
      isAgentPermitted = true;
    } else if (action.action === "send_nudge" && agentPerms.includes("campaign.send")) {
      isAgentPermitted = true;
    }

    // 2. SKU Whitelist & Catalog Constraints Check
    let isSkuWhitelisted = true;
    let isWithinStockLimit = true;
    let isWithinMaxQuantity = true;

    if (action.sku) {
      const product = await prisma.product.findUnique({
        where: { sku: action.sku },
      });

      if (!product) {
        isSkuWhitelisted = false;
      } else {
        const qty = action.quantity || 1;
        if (product.stock < qty) {
          isWithinStockLimit = false;
        }
        if (qty > product.maxQtyPerOrder) {
          isWithinMaxQuantity = false;
        }
      }
    }

    // 3. Buyer Budget Check
    let isWithinBuyerBudget = true;
    if (action.budget_paise !== undefined && action.amount_paise > action.budget_paise) {
      isWithinBuyerBudget = false;
    }

    // 4. Session Spending Cap Check
    const existingSessionOrders = await prisma.order.findMany({
      where: {
        sessionId: action.session_id,
        status: { in: ["CREATED", "COMPLETED"] },
      },
    });
    const sessionSpentPaise = existingSessionOrders.reduce((sum, o) => sum + o.amountPaise, 0);
    const isWithinSessionCap = sessionSpentPaise + action.amount_paise <= SESSION_CAP_PAISE;

    // 5. Velocity Limit Check (Rolling 10 minutes)
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
    const recentOrders = await prisma.order.findMany({
      where: {
        buyerAgentId: action.buyer_agent_id,
        createdAt: { gte: tenMinutesAgo },
        status: { in: ["CREATED", "COMPLETED"] },
      },
    });
    const recentSpentPaise = recentOrders.reduce((sum, o) => sum + o.amountPaise, 0);
    const isWithinVelocityLimit = recentSpentPaise + action.amount_paise <= VELOCITY_CAP_PAISE;

    // 6. Discount Ceiling Check
    let isWithinDiscountCeiling = true;
    if (action.discount_percent !== undefined) {
      if (action.discount_percent > DISCOUNT_CEILING_PERCENT) {
        isWithinDiscountCeiling = false;
      }
    }

    // Assemble Checks Matrix
    const checks: GateChecks = {
      agent_permitted: isAgentPermitted,
      sku_whitelisted: isSkuWhitelisted,
      within_stock_limit: isWithinStockLimit,
      within_max_quantity: isWithinMaxQuantity,
      within_buyer_budget: isWithinBuyerBudget,
      within_session_cap: isWithinSessionCap,
      within_velocity_limit: isWithinVelocityLimit,
      within_discount_ceiling: isWithinDiscountCeiling,
    };

    const approved = Object.values(checks).every(Boolean);

    // Determine Rejection Reason if any
    let reason = "within all configured bounds";
    if (!approved) {
      const failures: string[] = [];
      if (!isAgentPermitted) failures.push(`Agent '${action.requested_by}' lacks permission for '${action.action}'`);
      if (!isSkuWhitelisted) failures.push(`SKU '${action.sku}' is not whitelisted or not found`);
      if (!isWithinStockLimit) failures.push(`Requested quantity exceeds available stock`);
      if (!isWithinMaxQuantity) failures.push(`Quantity exceeds catalog limit per order`);
      if (!isWithinBuyerBudget) failures.push(`Cart total (₹${(action.amount_paise / 100).toFixed(2)}) exceeds buyer budget (₹${((action.budget_paise || 0) / 100).toFixed(2)})`);
      if (!isWithinSessionCap) failures.push(`Transaction exceeds session cap of ₹${(SESSION_CAP_PAISE / 100).toLocaleString()}`);
      if (!isWithinVelocityLimit) failures.push(`Velocity cap of ₹${(VELOCITY_CAP_PAISE / 100).toLocaleString()} / 10 min exceeded`);
      if (!isWithinDiscountCeiling) failures.push(`Requested discount (${action.discount_percent}%) exceeds merchant ceiling (${DISCOUNT_CEILING_PERCENT}%)`);

      reason = failures.join("; ");
    }

    const decision: GateDecision = {
      decision_id: decisionId,
      requested_by: action.requested_by,
      action: action.action,
      amount_paise: action.amount_paise,
      checks,
      result: approved ? "approved" : "rejected",
      reason,
      timestamp,
    };

    // Audit every single Gatekeeper evaluation
    await AuditLogService.write({
      decisionId: decision.decision_id,
      sessionId: action.session_id,
      agent: "GATEKEEPER",
      action: action.action,
      status: approved ? "APPROVED" : "REJECTED",
      result: decision.result,
      reason: decision.reason,
      amountPaise: action.amount_paise,
      metadata: {
        requested_by: action.requested_by,
        sku: action.sku,
        checks: decision.checks,
      },
    });

    return decision;
  }
}
