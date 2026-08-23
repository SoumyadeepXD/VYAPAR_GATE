import { GateDecision } from "../types/gatekeeper.js";
import { createRazorpayOrderInternal, RazorpayOrderResult } from "./razorpay.js";
import { FailureSimulator } from "./failure_simulator.js";

export class GatekeeperRejectedError extends Error {
  constructor(reason: string) {
    super(`Gatekeeper Rejected Payment: ${reason}`);
    this.name = "GatekeeperRejectedError";
  }
}

export class PaymentGatewayTimeoutError extends Error {
  constructor(message = "Razorpay payment gateway unresponsive (timeout)") {
    super(message);
    this.name = "PaymentGatewayTimeoutError";
  }
}

export interface ApprovedPaymentRequest {
  amount_paise: number;
  currency?: string;
  receipt: string;
  notes: Record<string, string>;
}

export class ApprovedPaymentService {
  /**
   * The ONLY authorized gateway path to create a Razorpay order.
   * UNCONDITIONALLY throws GatekeeperRejectedError if decision is not "approved".
   */
  static async createOrder(
    gateDecision: GateDecision,
    request: ApprovedPaymentRequest
  ): Promise<RazorpayOrderResult> {
    // 1. Strict Gatekeeper Decision Validation
    if (!gateDecision || gateDecision.result !== "approved") {
      throw new GatekeeperRejectedError(
        gateDecision?.reason || "Gatekeeper decision was not approved"
      );
    }

    // 2. Failure Simulator Check (Demo Mode)
    const failureActive = await FailureSimulator.isFailureModeActive();
    if (failureActive) {
      // Simulate gateway timeout failure
      throw new PaymentGatewayTimeoutError("Payment gateway unresponsive (simulated timeout)");
    }

    // 3. Execute Order Creation via Razorpay Test API
    return await createRazorpayOrderInternal(
      request.amount_paise,
      request.currency || "INR",
      request.receipt,
      request.notes
    );
  }
}
