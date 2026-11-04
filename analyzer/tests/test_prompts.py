from analyzer.prompts import (
    PROMPT_VERSION,
    SYSTEM_PROMPT,
    build_user_prompt,
    build_repair_prompt,
)


def test_prompt_version():
    assert PROMPT_VERSION == "v1"


def test_system_prompt_rules():
    assert "time_complexity" in SYSTEM_PROMPT
    assert "space_complexity" in SYSTEM_PROMPT
    assert "^O\\(.+\\)$" in SYSTEM_PROMPT


def test_build_user_prompt():
    prompt = build_user_prompt("Two Sum", "two-sum", "cpp", "class Solution {};")
    assert "Problem: Two Sum (two-sum)" in prompt
    assert "Language: cpp" in prompt
    assert "class Solution {};" in prompt


def test_build_repair_prompt():
    prompt = build_repair_prompt("invalid output", "ValidationError details")
    assert "invalid output" in prompt
    assert "ValidationError details" in prompt
    assert "^O\\(.+\\)$" in prompt
