import uuid
import json
import os
from typing import Optional, Dict, Any, List
from sqlalchemy.ext.asyncio import AsyncSession
from backend.core.security import validate_agent_permission
from backend.schemas.buyer import (
    BuyerChatResponseData,
    ProductSelectedInfo,
    CheckoutResultInfo,
)
from backend.schemas.checkout import CheckoutIntent, CheckoutItem
from backend.services.catalog_service import CatalogService
from backend.services.audit_service import AuditService
from backend.ai.llm_client import get_local_llm, LocalLLM
from backend.ai.tool_registry import BUYER_TOOLS
from backend.agents.checkout_agent import CheckoutAgent


class BuyerAgent:
    AGENT_ID = "buyer_agent"

    def __init__(self, llm: Optional[LocalLLM] = None):
        self.llm = llm or get_local_llm()
        self._system_prompt = self._load_system_prompt()

    def _load_system_prompt(self) -> str:
        prompt_path = os.path.join(os.path.dirname(__file__), "..", "ai", "prompts", "buyer.txt")
        if os.path.exists(prompt_path):
            with open(prompt_path, "r", encoding="utf-8") as f:
                return f.read()
        return "You are the Vyapar Gate autonomous buyer agent operating under local AI inference."

    async def run_shopping_session(
        self,
        user_message: str,
        budget_paise: int = 200000,
        session_id: Optional[str] = None,
        db_session: Optional[AsyncSession] = None,
    ) -> BuyerChatResponseData:
        """
        Execute autonomous shopping loop:
        1. Local LLM tool call -> search catalog
        2. Inspect matches & budget constraints
        3. Local LLM product selection
        4. Construct CheckoutIntent
        5. Pass to Checkout Agent -> Gatekeeper -> Razorpay
        """
        validate_agent_permission(self.AGENT_ID, "search_catalog")
        validate_agent_permission(self.AGENT_ID, "create_checkout_intent")

        session_id = session_id or f"sess_{uuid.uuid4().hex[:10]}"
        thought_process: List[str] = []

        # Audit initial buyer reasoning trigger
        await AuditService.record_audit(
            session_id=session_id,
            agent=self.AGENT_ID,
            action="buyer_reasoning_start",
            status="SUCCESS",
            result="session_started",
            reason=f"Buyer agent activated for prompt: '{user_message}' (Budget: ₹{budget_paise/100:.2f})",
            amount_paise=budget_paise,
            metadata={"user_message": user_message, "budget_paise": budget_paise},
            db_session=db_session,
        )

        thought_process.append(f"Analyzing user goal: '{user_message}' with budget ceiling ₹{budget_paise/100:.2f}")

        # Step 1: Query Local Model
        messages = [
            {"role": "system", "content": self._system_prompt},
            {"role": "user", "content": f"{user_message} (My budget is ₹{budget_paise/100:.2f})"},
        ]

        llm_response = await self.llm.generate(messages, tools=BUYER_TOOLS)

        # Step 2: Handle Local LLM Tool Calls (e.g. search_catalog)
        selected_product = None
        query_str = user_message

        if llm_response.tool_calls:
            for tc in llm_response.tool_calls:
                if tc.name == "search_catalog":
                    query_arg = tc.arguments.get("query", user_message)
                    max_price = tc.arguments.get("max_price_paise", budget_paise)
                    thought_process.append(f"Local AI calling tool: search_catalog(query='{query_arg}', max_price={max_price})")

                    search_results = await CatalogService.search_products(
                        query=query_arg,
                        max_price_paise=None,  # Search without hard limit so we can compare and evaluate budget
                        db_session=db_session,
                    )

                    await AuditService.record_audit(
                        session_id=session_id,
                        agent=self.AGENT_ID,
                        action="catalog_search",
                        status="SUCCESS",
                        result=f"{len(search_results)}_matches",
                        reason=f"Queried merchant catalog for '{query_arg}'",
                        amount_paise=0,
                        metadata={"query": query_arg, "count": len(search_results)},
                        db_session=db_session,
                    )

                    thought_process.append(f"Catalog returned {len(search_results)} candidates")

                    if search_results:
                        # Find closest matching product
                        selected_product = search_results[0]
                        thought_process.append(
                            f"Evaluated product '{selected_product.name}' (SKU: {selected_product.sku}) - Price: ₹{selected_product.price_paise/100:.2f}"
                        )
                        break

        # Fallback search if model did not emit tool call
        if not selected_product:
            results = await CatalogService.search_products(query=user_message, db_session=db_session)
            if results:
                selected_product = results[0]
                thought_process.append(f"Selected candidate: '{selected_product.name}' (₹{selected_product.price_paise/100:.2f})")

        # Step 3: Check if product was found
        if not selected_product:
            thought_process.append("No matching products found in merchant catalog.")
            return BuyerChatResponseData(
                reply="I searched the merchant catalog but could not find any items matching your request.",
                agent=self.AGENT_ID,
                model=self.llm.model_name,
                local=True,
                thought_process=thought_process,
            )

        # Step 4: Budget check evaluation in Buyer reasoning
        product_price = selected_product.price_paise
        is_over_budget = product_price > budget_paise

        if is_over_budget:
            thought_process.append(
                f"Budget Violation Detected: Product price ₹{product_price/100:.2f} exceeds stated budget ₹{budget_paise/100:.2f}."
            )
            thought_process.append("Constructing intent to submit to Gatekeeper for formal policy boundary evaluation.")

        # Step 5: Construct Checkout Intent
        intent_id = f"int_{uuid.uuid4().hex[:10]}"
        checkout_intent = CheckoutIntent(
            intent_id=intent_id,
            buyer_agent_id=self.AGENT_ID,
            session_id=session_id,
            budget_paise=budget_paise,
            items=[
                CheckoutItem(
                    sku=selected_product.sku,
                    quantity=1,
                    price_paise=product_price,
                    name=selected_product.name,
                )
            ],
        )

        thought_process.append(f"Constructed CheckoutIntent ({intent_id}) -> Dispatching to Checkout Agent & Gatekeeper")

        await AuditService.record_audit(
            session_id=session_id,
            agent=self.AGENT_ID,
            action="create_checkout_intent",
            status="CREATED",
            result="intent_dispatched",
            reason=f"Formulated checkout intent for {selected_product.name} (₹{product_price/100:.2f})",
            amount_paise=product_price,
            metadata={"intent_id": intent_id, "sku": selected_product.sku, "budget_paise": budget_paise},
            db_session=db_session,
        )

        # Step 6: Invoke Checkout Agent (which passes through Gatekeeper & Payment Service)
        checkout_response = await CheckoutAgent.process_checkout(
            intent=checkout_intent,
            db_session=db_session,
        )

        thought_process.append(f"Gatekeeper/Payment Result: {checkout_response.status} - {checkout_response.message}")

        # Formulate human-friendly reply
        if checkout_response.status == "CREATED":
            reply_text = (
                f"I found the **{selected_product.name}** for **₹{product_price/100:.2f}**, which is within your budget. "
                f"The transaction was verified by the deterministic Gatekeeper and a Razorpay Test Mode order "
                f"(`{checkout_response.razorpay_order_id}`) was successfully generated!"
            )
        elif checkout_response.status == "REJECTED":
            reply_text = (
                f"I located **{selected_product.name}** for ₹{product_price/100:.2f}, but the purchase was **REJECTED** "
                f"by the merchant Gatekeeper: {checkout_response.message}."
            )
        elif checkout_response.status == "HELD":
            reply_text = (
                f"I selected **{selected_product.name}** for ₹{product_price/100:.2f}. "
                f"The gateway timed out during processing, so the order has been placed in **HELD** status. "
                f"Vyapar Gate's idempotency guarantee ensures no duplicate debit can occur."
            )
        else:
            reply_text = f"Checkout processing completed with status: {checkout_response.status} ({checkout_response.message})."

        return BuyerChatResponseData(
            reply=reply_text,
            agent=self.AGENT_ID,
            model=self.llm.model_name,
            local=True,
            action="create_checkout_intent",
            intent_id=intent_id,
            thought_process=thought_process,
            product_selected=ProductSelectedInfo(
                sku=selected_product.sku,
                name=selected_product.name,
                description=selected_product.description,
                price_paise=selected_product.price_paise,
            ),
            checkout_result=CheckoutResultInfo(
                status=checkout_response.status,
                message=checkout_response.message,
                decision=checkout_response.decision,
                razorpay_order_id=checkout_response.razorpay_order_id,
            ),
        )


buyer_agent = BuyerAgent()
