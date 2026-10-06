from dataclasses import dataclass

# 반올림만 다른 답(예: 10.9236 대 10.9)은 수학이 맞은 것으로 본다.
TOLERANCE = 0.05


@dataclass(frozen=True)
class AnswerResult:
    correct: bool
    explanation: str


def is_close(a: float, b: float, tolerance: float = TOLERANCE) -> bool:
    return abs(a - b) < tolerance
