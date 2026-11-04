import json
import re
from typing import Tuple
from .models import ComplexityResult

JSON_BLOCK_PATTERN = re.compile(r"```(?:json)?\s*([\s\S]*?)\s*```")


def extract_json_string(text: str) -> str:
    stripped = text.strip()
    match = JSON_BLOCK_PATTERN.search(stripped)
    if match:
        return match.group(1).strip()
    return stripped


def parse_and_validate_complexity(raw_text: str) -> ComplexityResult:
    json_str = extract_json_string(raw_text)
    data = json.loads(json_str)
    if not isinstance(data, dict):
        raise ValueError("LLM response is not a JSON object")

    # Normalize keys if camelCase was returned by the LLM
    normalized = {}
    for k, v in data.items():
        if k in ("timeComplexity", "time_complexity"):
            normalized["time_complexity"] = v
        elif k in ("spaceComplexity", "space_complexity"):
            normalized["space_complexity"] = v
        else:
            normalized[k] = v

    return ComplexityResult.model_validate(normalized)
