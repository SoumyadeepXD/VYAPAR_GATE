import Razorpay from "razorpay";
import dotenv from "dotenv";

dotenv.config();

const key_id = process.env.RAZORPAY_KEY_ID;
const key_secret = process.env.RAZORPAY_KEY_SECRET;

export const isSimulatedRazorpay = !key_id || !key_secret;

let razorpayClient: Razorpay | null = null;

if (!isSimulatedRazorpay) {
  razorpayClient = new Razorpay({
    key_id: key_id!,
    key_secret: key_secret!,
  });
} else {
  console.log(
    "Razorpay Test Mode credentials not configured. Running in simulated gateway mode."
  );
}

export interface RazorpayOrderResult {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
  notes: Record<string, string>;
}

export async function createRazorpayOrderInternal(
  amountPaise: number,
  currency: string = "INR",
  receipt: string,
  notes: Record<string, string>
): Promise<RazorpayOrderResult> {
  if (razorpayClient) {
    const order = await razorpayClient.orders.create({
      amount: amountPaise,
      currency: currency,
      receipt: receipt,
      notes: notes,
    });
    return {
      id: order.id,
      amount: Number(order.amount),
      currency: order.currency,
      receipt: order.receipt || receipt,
      status: order.status,
      notes: (order.notes as Record<string, string>) || notes,
    };
  }

  // Simulated Razorpay Order Creation
  const simulatedId = `order_sim_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  return {
    id: simulatedId,
    amount: amountPaise,
    currency,
    receipt,
    status: "created",
    notes,
  };
}
