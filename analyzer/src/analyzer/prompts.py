from typing import Dict, Any

PROMPT_VERSION = "v1"

SYSTEM_PROMPT = """You are an expert algorithm complexity analyzer.
Given a programming problem title and an accepted code solution, determine its time and space complexity in Big-O notation.

You MUST respond ONLY with a valid JSON object (no markdown code blocks, no explanation text outside the JSON) conforming to this schema:
{
  "time_complexity": "O(...)",
  "space_complexity": "O(...)",
  "explanation": "Max 3 concise sentences explaining the derivation.",
  "confidence": 0.95
}

Rules:
1. "time_complexity" and "space_complexity" MUST strictly match the regex ^O\\(.+\\)$, e.g. "O(n)", "O(n log n)", "O(1)", "O(V + E)".
2. "explanation" must be at most 3 clear, concise sentences.
3. "confidence" must be a float between 0.0 and 1.0.
4. Output raw JSON only.
"""


def build_user_prompt(
    problem_title: str, problem_slug: str, language: str, code: str
) -> str:
    return f"""Problem: {problem_title} ({problem_slug})
Language: {language}

Solution code:
```{language}
{code}
```

Derive the worst-case Time and Space complexity. Respond with raw JSON only."""


def build_repair_prompt(invalid_output: str, error_message: str) -> str:
    return f"""Your previous response was invalid.
Error details: {error_message}

Previous output:
{invalid_output}

Please fix the output and respond ONLY with valid JSON with keys "time_complexity", "space_complexity", "explanation", and "confidence". Both complexities MUST strictly match ^O\\(.+\\)$."""
