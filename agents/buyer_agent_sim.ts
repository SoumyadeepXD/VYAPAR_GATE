import Anthropic from "@anthropic-ai/sdk";
import dotenv from "dotenv";
import { CatalogAgent } from "./catalog_agent.js";
import { CheckoutAgent } from "./checkout_agent.js";
import { prisma } from "../database/client.js";

dotenv.config();

const apiKey = process.env.ANTHROPIC_API_KEY;
const anthropic = apiKey ? new Anthropic({ apiKey }) : null;

export interface BuyerChatResponse {
  reply: string;
  thought_process?: string[];
  product_selected?: unknown;
  checkout_result?: unknown;
}

export class BuyerAgentSim {
  /**
   * Simulated Claude-powered AI Buyer Agent.
   * Interacts with Vyapar Gate strictly through public catalog/checkout interfaces.
   */
  static async handleBuyerChat(
    userMessage: string,
    budgetPaise: number = 200000, // ₹2,000 default budget
    sessionId: string = `session_${Date.now()}`,
    buyerAgentId: string = "agent_claude_buyer"
  ): Promise<BuyerChatResponse> {
    const thoughtProcess: string[] = [];

    // If Anthropic API key is available, use official Claude SDK tool calling
    if (anthropic) {
      try {
        thoughtProcess.push(`[Claude Agent] Analyzing query: "${userMessage}" with budget ₹${(budgetPaise / 100).toLocaleString()}`);
        
        const tools: Anthropic.Tool[] = [
          {
            name: "search_catalog",
            description: "Search merchant product catalog by query or max price in paise",
            input_schema: {
              type: "object",
              properties: {
                query: { type: "string" },
                max_price_paise: { type: "number" },
              },
            },
          },
          {
            name: "create_checkout_intent",
            description: "Submit a checkout intent to purchase a selected SKU",
            input_schema: {
              type: "object",
              properties: {
                sku: { type: "string" },
                qty: { type: "number" },
              },
              required: ["sku", "qty"],
            },
          },
        ];

        const systemPrompt = `You are an autonomous shopping agent.
Your job is to purchase a product on behalf of a user.
You may:
- inspect the merchant catalog
- compare products
- choose an item
- create a checkout intent

You may not:
- bypass merchant APIs
- access Razorpay directly
- modify merchant policy
- override spending limits
- invent products
- invent prices
- claim an order succeeded unless the merchant API confirms it

Always respect the user's budget of ₹${(budgetPaise / 100).toLocaleString()} (${budgetPaise} paise).
When a transaction is rejected, explain why clearly.
When a payment gateway fails, do not retry blindly. Respect merchant's idempotency and order state.`;

        const messages: Anthropic.MessageParam[] = [
          { role: "user", content: userMessage },
        ];

        const response = await anthropic.messages.create({
          model: "claude-3-5-sonnet-20241022",
          max_tokens: 1024,
          system: systemPrompt,
          messages,
          tools,
        });

        thoughtProcess.push(`[Claude Response] Received initial tool evaluation.`);

        let selectedProduct = null;
        let checkoutResult = null;

        // Process tool calls if any
        if (response.stop_reason === "tool_use") {
          for (const block of response.content) {
            if (block.type === "tool_use") {
              if (block.name === "search_catalog") {
                const args = block.input as { query?: string; max_price_paise?: number };
                thoughtProcess.push(`[Tool Call] search_catalog(query="${args.query || ""}", maxPrice=${args.max_price_paise || budgetPaise})`);
                const items = await CatalogAgent.searchCatalog(args.query, args.max_price_paise || budgetPaise, sessionId);
                thoughtProcess.push(`[Catalog] Found ${items.length} matching item(s).`);

                if (items.length > 0) {
                  selectedProduct = items[0];
                  thoughtProcess.push(`[Decision] Selected '${selectedProduct.name}' (SKU: ${selectedProduct.sku}) priced at ₹${(selectedProduct.price_paise / 100).toFixed(2)}.`);

                  // Create checkout intent
                  const intentId = `int_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
                  thoughtProcess.push(`[Checkout] Submitting intent ${intentId} to Vyapar Gate Checkout Agent...`);

                  checkoutResult = await CheckoutAgent.processCheckout({
                    intent_id: intentId,
                    buyer_agent_id: buyerAgentId,
                    session_id: sessionId,
                    budget_paise: budgetPaise,
                    items: [{ sku: selectedProduct.sku, qty: 1 }],
                  });

                  if (checkoutResult.success) {
                    thoughtProcess.push(`[Outcome] Checkout APPROVED and Razorpay Order Created!`);
                  } else if (checkoutResult.status === "HELD") {
                    thoughtProcess.push(`[Outcome] Razorpay gateway timed out. Order safely placed into HELD state with idempotency protection.`);
                  } else {
                    thoughtProcess.push(`[Outcome] Checkout REJECTED by Gatekeeper: ${checkoutResult.message}`);
                  }
                }
              }
            }
          }
        }

        const replyText = checkoutResult?.message || "I completed searching the catalog and processing your request with Vyapar Gate.";
        return {
          reply: replyText,
          thought_process: thoughtProcess,
          product_selected: selectedProduct,
          checkout_result: checkoutResult,
        };
      } catch (err) {
        console.warn("Claude API call failed or unconfigured, falling back to simulated deterministic agent mode:", err);
      }
    }

    // Deterministic Simulated AI Buyer Logic (Runs if ANTHROPIC_API_KEY is not provided or fails)
    thoughtProcess.push(`[Simulated AI Buyer] Analyzing user request: "${userMessage}"`);
    thoughtProcess.push(`[Simulated AI Buyer] Operating within budget of ₹${(budgetPaise / 100).toLocaleString()} (${budgetPaise} paise).`);

    // 1. Search catalog
    const catalog = await CatalogAgent.searchCatalog(userMessage.split(" ")[0], undefined, sessionId);
    thoughtProcess.push(`[Catalog Lookup] Found ${catalog.length} available items in merchant catalog.`);

    if (catalog.length === 0) {
      // Fallback search all
      const allItems = await CatalogAgent.searchCatalog(undefined, undefined, sessionId);
      const selected = allItems[0];
      if (!selected) {
        return {
          reply: "No products available in catalog.",
          thought_process: thoughtProcess,
        };
      }
      return this.executePurchaseForProduct(selected, budgetPaise, sessionId, buyerAgentId, thoughtProcess);
    }

    // Match best item by query keywords
    const lower = userMessage.toLowerCase();
    let bestProduct = catalog.find((item) => lower.includes(item.name.toLowerCase().split(" ")[0])) || catalog[0];

    return this.executePurchaseForProduct(bestProduct, budgetPaise, sessionId, buyerAgentId, thoughtProcess);
  }

  private static async executePurchaseForProduct(
    product: any,
    budgetPaise: number,
    sessionId: string,
    buyerAgentId: string,
    thoughtProcess: string[]
  ): Promise<BuyerChatResponse> {
    thoughtProcess.push(`[Product Selected] '${product.name}' (SKU: ${product.sku}) - Price: ₹${(product.price_paise / 100).toFixed(2)}.`);

    if (product.price_paise > budgetPaise) {
      thoughtProcess.push(`[Budget Warning] Product price (₹${(product.price_paise / 100).toFixed(2)}) exceeds buyer budget limit (₹${(budgetPaise / 100).toFixed(2)}).`);
    }

    const intentId = `int_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    thoughtProcess.push(`[Intent Created] Generated intent ${intentId}. Sending to Router -> Checkout Agent.`);

    const checkoutResult = await CheckoutAgent.processCheckout({
      intent_id: intentId,
      buyer_agent_id: buyerAgentId,
      session_id: sessionId,
      budget_paise: budgetPaise,
      items: [{ sku: product.sku, qty: 1 }],
    });

    if (checkoutResult.success) {
      thoughtProcess.push(`[Gatekeeper Verdict] APPROVED! Order created via Razorpay Test Mode.`);
    } else if (checkoutResult.status === "HELD") {
      thoughtProcess.push(`[Gatekeeper Verdict] HELD! Gateway unresponsive. Idempotency active to prevent duplicate orders.`);
    } else {
      thoughtProcess.push(`[Gatekeeper Verdict] REJECTED! Reason: ${checkoutResult.message}`);
    }

    return {
      reply: checkoutResult.message || `Processed intent for ${product.name}.`,
      thought_process: thoughtProcess,
      product_selected: product,
      checkout_result: checkoutResult,
    };
  }
}
