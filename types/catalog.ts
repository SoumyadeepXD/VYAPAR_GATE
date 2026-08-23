import { z } from "zod";

export const CatalogPoliciesSchema = z.object({
  returnable: z.boolean(),
  return_window_days: z.number().int().nonnegative(),
});

export const CatalogEntrySchema = z.object({
  sku: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  price_paise: z.number().int().positive(),
  currency: z.literal("INR"),
  stock: z.number().int().nonnegative(),
  max_qty_per_order: z.number().int().positive(),
  policies: CatalogPoliciesSchema,
});

export type CatalogPolicies = z.infer<typeof CatalogPoliciesSchema>;
export type CatalogEntry = z.infer<typeof CatalogEntrySchema>;
