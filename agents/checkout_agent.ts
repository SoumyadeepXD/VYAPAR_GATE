import { prisma } from "../database/client.js";
import { AuditLogService } from "../audit/audit_log.js";
import { CheckoutIntent, CheckoutIntentSchema } from "../types/checkout.js";
import { Gatekeeper } from "./gatekeeper.js";
import { ApprovedPaymentService, PaymentGatewayTimeoutError } from "../services/approved_payment.js";
import { IdempotencyService } from "../services/idempotency.js";

export interface CheckoutResult {
  success: boolean;
  status: "CREATED" | "HELD" | "REJECTED" | "FAILED" | "EXISTING";
  order?: unknown;
  decision?: unknown;
  message?: string;
}

export class CheckoutAgent {
  /**
   * Orchestrates checkout intent validation, Gatekeeper security check,
   * idempotent payment creation, and failure-state handling.
   */
  static async processCheckout(intentInput: unknown): Promise<CheckoutResult> {
    // 1. Validate Schema
    const validation = CheckoutIntentSchema.safeParse(intentInput);
    if (!validation.success) {
      const errorMsg = validation.error.errors.map((e) => `${e.path.join(".")}: ${e.message}`).join(", ");
      await AuditLogService.write({
        sessionId: (intentInput as Record<string, string>)?.session_id || "session_unknown",
        agent: "CHECKOUT_AGENT",
        action: "validate_intent",
        status: "REJECTED",
        amountPaise: 0,
        reason: `Invalid checkout intent schema: ${errorMsg}`,
      });
      return {
        success: false,
        status: "REJECTED",
        message: `Schema Validation Error: ${errorMsg}`,
      };
    }

    const intent: CheckoutIntent = validation.data;
    const receipt = `receipt_${intent.intent_id}`;

    // 2. Audit intent received
    await AuditLogService.write({
      sessionId: intent.session_id,
      agent: "CHECKOUT_AGENT",
      action: "intent_received",
      status: "REQUESTED",
      amountPaise: 0,
      metadata: { intent_id: intent.intent_id, items: intent.items },
    });

    // 3. Idempotency Check: Existing Order Detection
    const existingOrder = await IdempotencyService.findExistingOrder(intent.intent_id, receipt);
    if (existingOrder) {
      await AuditLogService.write({
        sessionId: intent.session_id,
        agent: "CHECKOUT_AGENT",
        action: "existing_order_detected",
        status: "SUCCESS",
        amountPaise: existingOrder.amountPaise,
        metadata: {
          existing_order_id: existingOrder.id,
          razorpay_order_id: existingOrder.razorpayOrderId,
          status: existingOrder.status,
        },
      });

      return {
        success: true,
        status: "EXISTING",
        order: {
          id: existingOrder.id,
          intent_id: existingOrder.intentId,
          session_id: existingOrder.sessionId,
          buyer_agent_id: existingOrder.buyerAgentId,
          razorpay_order_id: existingOrder.razorpayOrderId,
          amount_paise: existingOrder.amountPaise,
          currency: existingOrder.currency,
          status: existingOrder.status,
          receipt: existingOrder.receipt,
          items: JSON.parse(existingOrder.itemsJson),
          created_at: existingOrder.createdAt,
        },
        message: "Existing order detected. Duplicate order creation prevented by idempotency boundary.",
      };
    }

    // 4. Item lookup and amount calculation
    let totalAmountPaise = 0;
    const itemDetails = [];

    for (const item of intent.items) {
      const product = await prisma.product.findUnique({
        where: { sku: item.sku },
      });

      if (!product) {
        await AuditLogService.write({
          sessionId: intent.session_id,
          agent: "CHECKOUT_AGENT",
          action: "catalog_lookup",
          status: "REJECTED",
          amountPaise: 0,
          reason: `SKU '${item.sku}' not found in catalog`,
        });
        return {
          success: false,
          status: "REJECTED",
          message: `Unknown SKU '${item.sku}'`,
        };
      }

      const itemTotal = product.pricePaise * item.qty;
      totalAmountPaise += itemTotal;

      itemDetails.push({
        sku: product.sku,
        name: product.name,
        qty: item.qty,
        unit_price_paise: product.pricePaise,
        total_price_paise: itemTotal,
      });
    }

    // Apply discount if requested
    if (intent.discount_percent && intent.discount_percent > 0) {
      const discountPaise = Math.round((totalAmountPaise * intent.discount_percent) / 100);
      totalAmountPaise = Math.max(0, totalAmountPaise - discountPaise);
    }

    // 5. Request Gatekeeper Evaluation
    await AuditLogService.write({
      sessionId: intent.session_id,
      agent: "CHECKOUT_AGENT",
      action: "gatekeeper_check",
      status: "REQUESTED",
      amountPaise: totalAmountPaise,
      metadata: { items: itemDetails, budget_paise: intent.budget_paise },
    });

    const gateDecision = await Gatekeeper.gatekeep({
      requested_by: "checkout_agent",
      action: "create_order",
      amount_paise: totalAmountPaise,
      sku: intent.items[0]?.sku,
      quantity: intent.items[0]?.qty,
      discount_percent: intent.discount_percent,
      buyer_agent_id: intent.buyer_agent_id,
      session_id: intent.session_id,
      budget_paise: intent.budget_paise,
    });

    if (gateDecision.result !== "approved") {
      await AuditLogService.write({
        decisionId: gateDecision.decision_id,
        sessionId: intent.session_id,
        agent: "CHECKOUT_AGENT",
        action: "checkout_requested",
        status: "REJECTED",
        amountPaise: totalAmountPaise,
        reason: gateDecision.reason,
      });

      return {
        success: false,
        status: "REJECTED",
        decision: gateDecision,
        message: `Checkout blocked by Gatekeeper: ${gateDecision.reason}`,
      };
    }

    // 6. Gatekeeper Approved -> Attempt Order Creation via ApprovedPaymentService
    await AuditLogService.write({
      decisionId: gateDecision.decision_id,
      sessionId: intent.session_id,
      agent: "CHECKOUT_AGENT",
      action: "checkout_requested",
      status: "APPROVED",
      amountPaise: totalAmountPaise,
    });

    try {
      const razorpayOrder = await ApprovedPaymentService.createOrder(gateDecision, {
        amount_paise: totalAmountPaise,
        currency: "INR",
        receipt: receipt,
        notes: {
          buyer_agent_id: intent.buyer_agent_id,
          session_id: intent.session_id,
          intent_id: intent.intent_id,
        },
      });

      // Save Order in Database
      const orderRecord = await prisma.order.create({
        data: {
          intentId: intent.intent_id,
          sessionId: intent.session_id,
          buyerAgentId: intent.buyer_agent_id,
          razorpayOrderId: razorpayOrder.id,
          amountPaise: totalAmountPaise,
          currency: "INR",
          status: "CREATED",
          receipt: receipt,
          itemsJson: JSON.stringify(itemDetails),
        },
      });

      await AuditLogService.write({
        decisionId: gateDecision.decision_id,
        sessionId: intent.session_id,
        agent: "RAZORPAY",
        action: "order_created",
        status: "SUCCESS",
        amountPaise: totalAmountPaise,
        metadata: {
          razorpay_order_id: razorpayOrder.id,
          receipt: receipt,
        },
      });

      return {
        success: true,
        status: "CREATED",
        decision: gateDecision,
        order: {
          id: orderRecord.id,
          intent_id: orderRecord.intentId,
          session_id: orderRecord.sessionId,
          buyer_agent_id: orderRecord.buyerAgentId,
          razorpay_order_id: orderRecord.razorpayOrderId,
          amount_paise: orderRecord.amountPaise,
          currency: orderRecord.currency,
          status: orderRecord.status,
          receipt: orderRecord.receipt,
          items: itemDetails,
          created_at: orderRecord.createdAt,
        },
        message: "Razorpay Test Mode Order successfully created.",
      };
    } catch (error) {
      if (error instanceof PaymentGatewayTimeoutError) {
        // Handle Failure State gracefully
        await AuditLogService.write({
          decisionId: gateDecision.decision_id,
          sessionId: intent.session_id,
          agent: "RAZORPAY",
          action: "razorpay_timeout",
          status: "HELD",
          reason: "Payment gateway unresponsive (simulated timeout)",
          amountPaise: totalAmountPaise,
        });

        // Store held order record in database so retries can find it
        const heldOrder = await prisma.order.create({
          data: {
            intentId: intent.intent_id,
            sessionId: intent.session_id,
            buyerAgentId: intent.buyer_agent_id,
            razorpayOrderId: `held_timeout_${Date.now()}`,
            amountPaise: totalAmountPaise,
            currency: "INR",
            status: "HELD",
            receipt: receipt,
            itemsJson: JSON.stringify(itemDetails),
          },
        });

        await AuditLogService.write({
          decisionId: gateDecision.decision_id,
          sessionId: intent.session_id,
          agent: "GATEKEEPER",
          action: "order_state",
          status: "HELD",
          reason: "Payment gateway unresponsive. Order held safely. Idempotency active.",
          amountPaise: totalAmountPaise,
        });

        return {
          success: false,
          status: "HELD",
          decision: gateDecision,
          order: {
            id: heldOrder.id,
            intent_id: heldOrder.intentId,
            session_id: heldOrder.sessionId,
            buyer_agent_id: heldOrder.buyerAgentId,
            status: "HELD",
            amount_paise: totalAmountPaise,
            items: itemDetails,
          },
          message: "Payment gateway unresponsive. Order placed into HELD state safely with idempotency protection.",
        };
      }

      throw error;
    }
  }
}
