import { z } from "zod";

export const CheckoutItemSchema = z.object({
  sku: z.string().min(1),
  qty: z.number().int().positive(),
});

export const CheckoutIntentSchema = z.object({
  intent_id: z.string().min(1),
  buyer_agent_id: z.string().min(1),
  session_id: z.string().min(1),
  budget_paise: z.number().int().positive(),
  items: z.array(CheckoutItemSchema).min(1),
  discount_percent: z.number().min(0).max(100).optional(),
});

export type CheckoutItem = z.infer<typeof CheckoutItemSchema>;
export type CheckoutIntent = z.infer<typeof CheckoutIntentSchema>;

export interface OrderRecord {
  id: string;
  intentId: string;
  sessionId: string;
  buyerAgentId: string;
  razorpayOrderId: string;
  amountPaise: number;
  currency: string;
  status: "PENDING" | "CREATED" | "HELD" | "FAILED" | "COMPLETED";
  receipt: string;
  itemsJson: string;
  createdAt: Date;
  updatedAt: Date;
}
