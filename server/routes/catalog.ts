import { Router } from "express";
import { CatalogAgent } from "../../agents/catalog_agent.js";

const router = Router();

// GET /api/catalog - List or search catalog
router.get("/", async (req, res) => {
  try {
    const query = req.query.q as string | undefined;
    const maxPrice = req.query.max_price ? parseInt(req.query.max_price as string, 10) : undefined;
    const sessionId = (req.query.session_id as string) || "session_default";

    const products = await CatalogAgent.searchCatalog(query, maxPrice, sessionId);
    res.json({ success: true, data: products });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/catalog/:sku - Get product details by SKU
router.get("/:sku", async (req, res) => {
  try {
    const { sku } = req.params;
    const sessionId = (req.query.session_id as string) || "session_default";

    const product = await CatalogAgent.getProductBySku(sku, sessionId);
    if (!product) {
      return res.status(404).json({ success: false, error: `Product with SKU '${sku}' not found` });
    }

    res.json({ success: true, data: product });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
