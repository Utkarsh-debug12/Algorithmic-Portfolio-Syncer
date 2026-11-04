import os
import sys
from typing import Optional, Protocol
import anthropic

from .models import ComplexityResult
from .prompts import SYSTEM_PROMPT, build_user_prompt, build_repair_prompt
from .parse import parse_and_validate_complexity


class LLMClientProtocol(Protocol):
    def complete(self, messages: list[dict], system: str) -> str: ...


class AnthropicClient:
    def __init__(
        self,
        api_key: Optional[str] = None,
        model: Optional[str] = None,
        max_tokens: int = 400,
        timeout_seconds: float = 20.0,
    ):
        self.api_key = api_key or os.getenv("ANTHROPIC_API_KEY", "")
        self.model = model or os.getenv("LLM_MODEL", "claude-3-5-sonnet-20241022")
        self.max_tokens = int(os.getenv("LLM_MAX_TOKENS", str(max_tokens)))
        self.timeout = float(os.getenv("LLM_TIMEOUT_SECONDS", str(timeout_seconds)))

        if not self.api_key or self.api_key.startswith("sk-ant-mock"):
            # Empty or placeholder
            pass

        self._client: Optional[anthropic.Anthropic] = None

    def _get_client(self) -> anthropic.Anthropic:
        if self._client is None:
            if not self.api_key:
                raise anthropic.AuthenticationError(
                    message="ANTHROPIC_API_KEY is not configured",
                    response=None,  # type: ignore
                    body=None,
                )
            self._client = anthropic.Anthropic(
                api_key=self.api_key,
                timeout=self.timeout,
            )
        return self._client

    def complete(self, messages: list[dict], system: str = SYSTEM_PROMPT) -> str:
        client = self._get_client()
        response = client.messages.create(
            model=self.model,
            max_tokens=self.max_tokens,
            system=system,
            messages=messages,
        )
        # Extract text content
        text_parts = []
        for block in response.content:
            if getattr(block, "type", "") == "text":
                text_parts.append(block.text)
        return "".join(text_parts)


def run_analysis_flow(
    client: LLMClientProtocol,
    problem_title: str,
    problem_slug: str,
    language: str,
    code: str,
) -> ComplexityResult:
    user_prompt = build_user_prompt(problem_title, problem_slug, language, code)
    messages = [{"role": "user", "content": user_prompt}]

    first_response = client.complete(messages=messages, system=SYSTEM_PROMPT)

    last_error: Optional[Exception] = None
    try:
        return parse_and_validate_complexity(first_response)
    except Exception as parse_err:
        last_error = parse_err
        sys.stderr.write(f"[analyzer] First attempt validation failed: {parse_err}\n")

    # Repair retry
    repair_prompt = build_repair_prompt(first_response, str(last_error))
    messages.append({"role": "assistant", "content": first_response})
    messages.append({"role": "user", "content": repair_prompt})

    second_response = client.complete(messages=messages, system=SYSTEM_PROMPT)
    return parse_and_validate_complexity(second_response)
