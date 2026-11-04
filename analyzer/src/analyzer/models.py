import re
from typing import Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator


class AnalysisRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    language: str
    problem_title: str = Field(alias="problemTitle")
    problem_slug: str = Field(alias="problemSlug")
    code: str
    prompt_version: str = Field(default="v1", alias="promptVersion")


COMPLEXITY_PATTERN = re.compile(r"^O\(.+\)$")


class ComplexityResult(BaseModel):
    time_complexity: str
    space_complexity: str
    explanation: str
    confidence: float = Field(ge=0.0, le=1.0)

    @field_validator("time_complexity", "space_complexity")
    @classmethod
    def validate_big_o(cls, v: str) -> str:
        clean = v.strip()
        if not COMPLEXITY_PATTERN.match(clean):
            raise ValueError(
                f"Complexity '{clean}' does not match pattern '^O\\(.+\\)$'"
            )
        return clean


class AnalysisSuccessResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    ok: bool = True
    time_complexity: str = Field(alias="timeComplexity")
    space_complexity: str = Field(alias="spaceComplexity")
    explanation: str
    confidence: float
    model: str


class AnalysisErrorResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    ok: bool = False
    error_code: str = Field(alias="errorCode")
    message: str
