import pytest
from pydantic import ValidationError
from analyzer.parse import extract_json_string, parse_and_validate_complexity


def test_extract_json_string_raw():
    raw = '{"time_complexity": "O(n)"}'
    assert extract_json_string(raw) == raw


def test_extract_json_string_fenced():
    fenced = '```json\n{"time_complexity": "O(n)"}\n```'
    assert extract_json_string(fenced) == '{"time_complexity": "O(n)"}'


def test_parse_valid_complexity():
    raw = """
    {
      "time_complexity": "O(n log n)",
      "space_complexity": "O(1)",
      "explanation": "Sorts the array in-place.",
      "confidence": 0.95
    }
    """
    res = parse_and_validate_complexity(raw)
    assert res.time_complexity == "O(n log n)"
    assert res.space_complexity == "O(1)"
    assert res.explanation == "Sorts the array in-place."
    assert res.confidence == 0.95


def test_parse_camel_case_keys():
    raw = """
    {
      "timeComplexity": "O(n)",
      "spaceComplexity": "O(n)",
      "explanation": "Hash table lookup.",
      "confidence": 0.9
    }
    """
    res = parse_and_validate_complexity(raw)
    assert res.time_complexity == "O(n)"
    assert res.space_complexity == "O(n)"


def test_parse_invalid_big_o():
    raw = """
    {
      "time_complexity": "Linear time",
      "space_complexity": "O(1)",
      "explanation": "Invalid format.",
      "confidence": 0.5
    }
    """
    with pytest.raises(ValidationError):
        parse_and_validate_complexity(raw)


def test_parse_confidence_out_of_bounds():
    raw = """
    {
      "time_complexity": "O(n)",
      "space_complexity": "O(1)",
      "explanation": "Bad confidence.",
      "confidence": 1.5
    }
    """
    with pytest.raises(ValidationError):
        parse_and_validate_complexity(raw)
