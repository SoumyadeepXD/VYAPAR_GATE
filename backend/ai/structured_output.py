import json
import re
from typing import Type, TypeVar, Optional, Any, Dict
from pydantic import BaseModel, ValidationError

T = TypeVar("T", bound=BaseModel)


class StructuredOutputParser:
    @staticmethod
    def parse_json_from_text(text: str) -> Optional[Dict[str, Any]]:
        """Extract JSON object from raw LLM output using markdown code fences or brace extraction."""
        if not text:
            return None

        # 1. Try markdown code block
        match = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", text)
        if match:
            try:
                return json.loads(match.group(1).strip())
            except Exception:
                pass

        # 2. Try outermost braces
        start = text.find("{")
        end = text.rfind("}")
        if start != -1 and end != -1 and end > start:
            try:
                return json.loads(text[start : end + 1])
            except Exception:
                pass

        # 3. Direct parse
        try:
            return json.loads(text)
        except Exception:
            return None

    @staticmethod
    def parse_to_schema(text: str, schema_cls: Type[T]) -> Optional[T]:
        """Parse text to a verified Pydantic model instance."""
        data = StructuredOutputParser.parse_json_from_text(text)
        if not data:
            return None
        try:
            return schema_cls.model_validate(data)
        except ValidationError:
            return None
