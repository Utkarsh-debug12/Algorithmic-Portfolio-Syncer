import json
import pytest
from pydantic import ValidationError
from analyzer.llm_client import run_analysis_flow


class MockLLMClient:
    def __init__(self, responses: list[str]):
        self.responses = list(responses)
        self.calls = []

    def complete(self, messages: list[dict], system: str) -> str:
        self.calls.append({"messages": messages, "system": system})
        if self.responses:
            return self.responses.pop(0)
        raise RuntimeError("No more mocked responses")


def test_run_analysis_flow_first_try():
    valid_json = json.dumps(
        {
            "time_complexity": "O(n)",
            "space_complexity": "O(1)",
            "explanation": "Iterates through array once.",
            "confidence": 0.95,
        }
    )
    mock = MockLLMClient([valid_json])
    result = run_analysis_flow(mock, "Two Sum", "two-sum", "cpp", "int a = 1;")
    assert result.time_complexity == "O(n)"
    assert result.space_complexity == "O(1)"
    assert len(mock.calls) == 1


def test_run_analysis_flow_repair_retry_success():
    invalid_json = "This is not json"
    valid_json = json.dumps(
        {
            "time_complexity": "O(log n)",
            "space_complexity": "O(1)",
            "explanation": "Binary search divides search space.",
            "confidence": 0.9,
        }
    )
    mock = MockLLMClient([invalid_json, valid_json])
    result = run_analysis_flow(
        mock, "Binary Search", "binary-search", "python", "def search(): pass"
    )
    assert result.time_complexity == "O(log n)"
    assert len(mock.calls) == 2


def test_run_analysis_flow_repair_retry_failure():
    invalid_1 = "bad"
    invalid_2 = "still bad"
    mock = MockLLMClient([invalid_1, invalid_2])
    with pytest.raises(Exception):
        run_analysis_flow(mock, "Problem", "prob", "cpp", "code")
