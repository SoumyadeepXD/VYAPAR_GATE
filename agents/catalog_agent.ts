import { prisma } from "../database/client.js";
import { AuditLogService } from "../audit/audit_log.js";
import { CatalogEntry } from "../types/catalog.js";

export class CatalogAgent {
  /**
   * READ-ONLY agent for catalog lookup.
   * Has ZERO permissions to create orders or access payment infrastructure.
   */
  static async searchCatalog(query?: string, maxPricePaise?: number, sessionId: string = "session_default"): Promise<CatalogEntry[]> {
    await AuditLogService.write({
      sessionId,
      agent: "CATALOG_AGENT",
      action: "catalog_lookup",
      status: "APPROVED",
      amountPaise: 0,
      metadata: { query, maxPricePaise },
    });

    const products = await prisma.product.findMany({
      where: {
        stock: { gt: 0 },
        ...(maxPricePaise ? { pricePaise: { lte: maxPricePaise } } : {}),
      },
    });

    let filtered = products;
    if (query) {
      const q = query.toLowerCase();
      filtered = products.filter(
        (p) => p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)
      );
    }

    return filtered.map((p) => ({
      sku: p.sku,
      name: p.name,
      description: p.description,
      price_paise: p.pricePaise,
      currency: p.currency as "INR",
      stock: p.stock,
      max_qty_per_order: p.maxQtyPerOrder,
      policies: JSON.parse(p.policiesJson),
    }));
  }

  static async getProductBySku(sku: string, sessionId: string = "session_default"): Promise<CatalogEntry | null> {
    const product = await prisma.product.findUnique({
      where: { sku },
    });

    if (!product) return null;

    await AuditLogService.write({
      sessionId,
      agent: "CATALOG_AGENT",
      action: "product_lookup",
      status: "APPROVED",
      amountPaise: product.pricePaise,
      metadata: { sku },
    });

    return {
      sku: product.sku,
      name: product.name,
      description: product.description,
      price_paise: product.pricePaise,
      currency: product.currency as "INR",
      stock: product.stock,
      max_qty_per_order: product.maxQtyPerOrder,
      policies: JSON.parse(product.policiesJson),
    };
  }
}
