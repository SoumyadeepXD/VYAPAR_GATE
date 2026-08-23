import { z } from "zod";

export const GateActionSchema = z.object({
  requested_by: z.enum([
    "catalog_agent",
    "checkout_agent",
    "upsell_agent",
    "campaign_agent",
    "buyer_agent",
  ]),
  action: z.enum([
    "create_order",
    "apply_discount",
    "catalog_read",
    "send_nudge",
  ]),
  amount_paise: z.number().int().nonnegative(),
  sku: z.string().optional(),
  quantity: z.number().int().positive().optional(),
  discount_percent: z.number().min(0).max(100).optional(),
  buyer_agent_id: z.string().min(1),
  session_id: z.string().min(1),
  budget_paise: z.number().int().nonnegative().optional(),
});

export type GateAction = z.infer<typeof GateActionSchema>;

export type GateResult = "approved" | "rejected";

export interface GateChecks {
  [key: string]: boolean;
}

export interface GateDecision {
  decision_id: string;
  requested_by: string;
  action: string;
  amount_paise: number;
  checks: GateChecks;
  result: GateResult;
  reason: string;
  timestamp: string;
}
