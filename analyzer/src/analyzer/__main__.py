import json
import os
import sys
from dotenv import load_dotenv
import anthropic

from .models import (
    AnalysisRequest,
    AnalysisSuccessResponse,
    AnalysisErrorResponse,
)
from .llm_client import AnthropicClient, run_analysis_flow


def main() -> int:
    load_dotenv()

    # Read stdin completely
    try:
        raw_input = sys.stdin.read()
        if not raw_input.strip():
            err_resp = AnalysisErrorResponse(
                errorCode="INVALID_INPUT",
                message="Empty stdin input",
            )
            sys.stdout.write(err_resp.model_dump_json(by_alias=True) + "\n")
            return 1
        data = json.loads(raw_input)
        req = AnalysisRequest.model_validate(data)
    except Exception as e:
        sys.stderr.write(f"[analyzer] Failed to parse input: {e}\n")
        err_resp = AnalysisErrorResponse(
            errorCode="INVALID_INPUT",
            message=f"Invalid request JSON: {str(e)}",
        )
        sys.stdout.write(err_resp.model_dump_json(by_alias=True) + "\n")
        return 1

    try:
        client = AnthropicClient()
        result = run_analysis_flow(
            client=client,
            problem_title=req.problem_title,
            problem_slug=req.problem_slug,
            language=req.language,
            code=req.code,
        )

        resp = AnalysisSuccessResponse(
            ok=True,
            timeComplexity=result.time_complexity,
            spaceComplexity=result.space_complexity,
            explanation=result.explanation,
            confidence=result.confidence,
            model=client.model,
        )
        sys.stdout.write(resp.model_dump_json(by_alias=True) + "\n")
        return 0

    except anthropic.AuthenticationError as e:
        sys.stderr.write(f"[analyzer] Auth error: {e}\n")
        err_resp = AnalysisErrorResponse(
            errorCode="LLM_AUTH",
            message="Anthropic authentication failed - check ANTHROPIC_API_KEY",
        )
        sys.stdout.write(err_resp.model_dump_json(by_alias=True) + "\n")
        return 1

    except anthropic.RateLimitError as e:
        sys.stderr.write(f"[analyzer] Rate limit: {e}\n")
        err_resp = AnalysisErrorResponse(
            errorCode="LLM_RATE_LIMIT",
            message=f"Anthropic rate limit exceeded: {str(e)}",
        )
        sys.stdout.write(err_resp.model_dump_json(by_alias=True) + "\n")
        return 1

    except anthropic.APITimeoutError as e:
        sys.stderr.write(f"[analyzer] Timeout: {e}\n")
        err_resp = AnalysisErrorResponse(
            errorCode="LLM_TIMEOUT",
            message="Anthropic request timed out",
        )
        sys.stdout.write(err_resp.model_dump_json(by_alias=True) + "\n")
        return 1

    except Exception as e:
        sys.stderr.write(f"[analyzer] Unexpected error: {e}\n")
        err_resp = AnalysisErrorResponse(
            errorCode="LLM_ERROR",
            message=str(e),
        )
        sys.stdout.write(err_resp.model_dump_json(by_alias=True) + "\n")
        return 1


if __name__ == "__main__":
    sys.exit(main())
