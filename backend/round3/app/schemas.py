from datetime import datetime
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


class Shot(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    a: float = Field(ge=-2, le=-.01)
    b: float = Field(ge=.1, le=8)
    start_time: float = Field(default=0, ge=0, le=86400)


class GameSubmission(BaseModel):
    model_config = ConfigDict(extra="forbid")
    submission_id: UUID
    randomized: bool = False
    nickname: str = Field(min_length=1, max_length=20)
    rounds: Annotated[list[Annotated[list[Shot], Field(min_length=1, max_length=3)]], Field(min_length=3, max_length=3)]

    @field_validator("nickname", mode="before")
    @classmethod
    def clean_nickname(cls, value):
        if not isinstance(value, str):
            raise ValueError("닉네임을 입력해 주세요.")
        value = value.strip()
        if any(not char.isprintable() for char in value):
            raise ValueError("닉네임에는 표시 가능한 문자만 사용할 수 있습니다.")
        return value


class GameResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    nickname: str
    points: int
    goals: int
    grade: str
    created_at: datetime


class RankingEntry(GameResponse):
    rank: int


class RankingResponse(BaseModel):
    entries: list[RankingEntry]
    total: int
    period: str
