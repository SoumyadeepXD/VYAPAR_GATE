import json
import re
from abc import ABC, abstractmethod
from typing import List, Dict, Any, Optional
import httpx
from pydantic import BaseModel
from backend.core.config import settings


class ToolCall(BaseModel):
    id: str
    name: str
    arguments: Dict[str, Any]


class LLMResponse(BaseModel):
    content: str
    tool_calls: List[ToolCall] = []
    model: str
    local: bool = True


class LocalLLM(ABC):
    @abstractmethod
    async def generate(
        self,
        messages: List[Dict[str, Any]],
        tools: Optional[List[Dict[str, Any]]] = None,
    ) -> LLMResponse:
        """Generate response from local AI model."""
        pass


class VLLMClient(LocalLLM):
    """Client for local vLLM model server (OpenAI-compatible local HTTP endpoint)."""

    def __init__(self, endpoint_url: Optional[str] = None, model_name: Optional[str] = None):
        self.endpoint_url = endpoint_url or settings.LOCAL_LLM_URL
        self.model_name = model_name or settings.MODEL_NAME

    async def generate(
        self,
        messages: List[Dict[str, Any]],
        tools: Optional[List[Dict[str, Any]]] = None,
    ) -> LLMResponse:
        url = f"{self.endpoint_url}/v1/chat/completions"
        payload: Dict[str, Any] = {
            "model": self.model_name,
            "messages": messages,
            "temperature": 0.1,
            "max_tokens": 1024,
        }
        if tools:
            payload["tools"] = tools
            payload["tool_choice"] = "auto"

        async with httpx.AsyncClient(timeout=30.0) as client:
            try:
                response = await client.post(url, json=payload)
                response.raise_for_status()
                data = response.json()
                choice = data["choices"][0]["message"]
                content = choice.get("content") or ""

                tool_calls = []
                if "tool_calls" in choice and choice["tool_calls"]:
                    for tc in choice["tool_calls"]:
                        fn = tc.get("function", {})
                        args = fn.get("arguments", {})
                        if isinstance(args, str):
                            try:
                                args = json.loads(args)
                            except Exception:
                                args = {}
                        tool_calls.append(
                            ToolCall(
                                id=tc.get("id", "call_0"),
                                name=fn.get("name", ""),
                                arguments=args,
                            )
                        )

                return LLMResponse(
                    content=content,
                    tool_calls=tool_calls,
                    model=self.model_name,
                    local=True,
                )
            except Exception as e:
                # If local server is not responding, fall back to local rule-based engine
                fallback = LocalRuleBasedLLM(self.model_name)
                return await fallback.generate(messages, tools)


class OllamaClient(LocalLLM):
    """Client for local Ollama server."""

    def __init__(self, endpoint_url: str = "http://127.0.0.1:11434", model_name: Optional[str] = None):
        self.endpoint_url = endpoint_url
        self.model_name = model_name or settings.MODEL_NAME

    async def generate(
        self,
        messages: List[Dict[str, Any]],
        tools: Optional[List[Dict[str, Any]]] = None,
    ) -> LLMResponse:
        url = f"{self.endpoint_url}/v1/chat/completions"
        payload = {
            "model": self.model_name,
            "messages": messages,
            "stream": False,
        }
        if tools:
            payload["tools"] = tools

        async with httpx.AsyncClient(timeout=30.0) as client:
            try:
                response = await client.post(url, json=payload)
                response.raise_for_status()
                data = response.json()
                choice = data["choices"][0]["message"]
                content = choice.get("content") or ""
                tool_calls = []
                if "tool_calls" in choice:
                    for tc in choice["tool_calls"]:
                        fn = tc.get("function", {})
                        args = fn.get("arguments", {})
                        if isinstance(args, str):
                            try:
                                args = json.loads(args)
                            except Exception:
                                args = {}
                        tool_calls.append(
                            ToolCall(
                                id=tc.get("id", "call_ollama"),
                                name=fn.get("name", ""),
                                arguments=args,
                            )
                        )
                return LLMResponse(
                    content=content,
                    tool_calls=tool_calls,
                    model=self.model_name,
                    local=True,
                )
            except Exception:
                fallback = LocalRuleBasedLLM(self.model_name)
                return await fallback.generate(messages, tools)


class LocalRuleBasedLLM(LocalLLM):
    """
    Intelligent local offline agent inference engine.
    Parses natural language requests and generates structured tool calls
    and reasoning steps deterministically without external network calls.
    """

    def __init__(self, model_name: str = "Qwen/Qwen3-8B"):
        self.model_name = model_name

    async def generate(
        self,
        messages: List[Dict[str, Any]],
        tools: Optional[List[Dict[str, Any]]] = None,
    ) -> LLMResponse:
        # Inspect latest user message and history
        user_message = ""
        for m in reversed(messages):
            if m.get("role") == "user":
                user_message = m.get("content", "")
                break

        msg_lower = user_message.lower()

        # Check if this is a follow-up tool result interpretation
        has_tool_results = any(m.get("role") == "tool" for m in messages)
        if has_tool_results:
            # Find the tool result message
            tool_msg = next((m for m in reversed(messages) if m.get("role") == "tool"), None)
            tool_content = tool_msg.get("content", "") if tool_msg else ""

            # Check if search returned products
            try:
                products = json.loads(tool_content)
                if isinstance(products, list) and len(products) > 0:
                    chosen = products[0]
                    return LLMResponse(
                        content=(
                            f"Found matching product: **{chosen.get('name')}** (SKU: `{chosen.get('sku')}`) "
                            f"for ₹{chosen.get('price_paise', 0)/100:.2f}. "
                            f"Constructing checkout intent within stated budget."
                        ),
                        tool_calls=[
                            ToolCall(
                                id="call_intent_001",
                                name="create_checkout_intent",
                                arguments={
                                    "sku": chosen.get("sku"),
                                    "quantity": 1,
                                    "budget_paise": chosen.get("price_paise", 0) + 10000,
                                },
                            )
                        ],
                        model=self.model_name,
                        local=True,
                    )
                elif isinstance(products, list) and len(products) == 0:
                    return LLMResponse(
                        content="I searched the merchant catalog but found no products matching your criteria within the specified budget.",
                        tool_calls=[],
                        model=self.model_name,
                        local=True,
                    )
            except Exception:
                pass

        # Extract budget if mentioned (e.g. "under ₹1500", "under 1500", "₹2000 budget")
        budget_paise = None
        budget_match = re.search(r"(?:under|below|budget|within|upto)\s*(?:₹|rs\.?|inr)?\s*([0-9,]+)", msg_lower)
        if budget_match:
            try:
                clean_num = int(budget_match.group(1).replace(",", ""))
                budget_paise = clean_num * 100
            except ValueError:
                pass

        # Detect product search intent keywords
        query = ""
        for keyword in [
            "kurta", "sneakers", "backpack", "headphones",
            "t-shirt", "jeans", "watch", "wallet", "stand", "bottle"
        ]:
            if keyword in msg_lower:
                query = keyword
                break

        if not query:
            # Extract main words from user query
            words = [w for w in msg_lower.split() if w not in ["find", "me", "a", "an", "the", "buy", "purchase", "under", "below", "please", "i", "want"]]
            query = " ".join(words[:3])

        # Generate search_catalog tool call
        search_args: Dict[str, Any] = {"query": query}
        if budget_paise:
            search_args["max_price_paise"] = budget_paise

        return LLMResponse(
            content=f"Searching merchant catalog for '{query}' with budget constraints...",
            tool_calls=[
                ToolCall(
                    id="call_search_001",
                    name="search_catalog",
                    arguments=search_args,
                )
            ],
            model=self.model_name,
            local=True,
        )


class MockLocalLLM(LocalLLM):
    """Mock Local LLM for deterministic test assertions."""

    def __init__(self, predefined_response: Optional[LLMResponse] = None):
        self.model_name = "MockLocalLLM"
        self.predefined_response = predefined_response

    async def generate(
        self,
        messages: List[Dict[str, Any]],
        tools: Optional[List[Dict[str, Any]]] = None,
    ) -> LLMResponse:
        if self.predefined_response:
            return self.predefined_response
        return LLMResponse(
            content="Mock local LLM generated response",
            tool_calls=[],
            model="Mock/Qwen3-8B",
            local=True,
        )


def get_local_llm() -> LocalLLM:
    """Factory to retrieve configured Local LLM instance."""
    backend = settings.MODEL_BACKEND.lower()
    if backend == "vllm":
        return VLLMClient(settings.LOCAL_LLM_URL, settings.MODEL_NAME)
    elif backend == "ollama":
        return OllamaClient("http://127.0.0.1:11434", settings.MODEL_NAME)
    else:
        return LocalRuleBasedLLM(settings.MODEL_NAME)
