import random
from dataclasses import dataclass
from typing import Literal

from games.bowling.circle import BallProblem
from games.bowling.common import AnswerResult, is_close

PI = 3.14

PIN_DIAMETER = 12
PIN_RADIUS = PIN_DIAMETER // 2
PINS: dict[int, int] = {4: 22, 5: 53, 6: 83, 7: 7, 8: 37, 9: 68, 10: 98}

LANE_WIDTH = 105
Outcome = Literal["spare", "thick", "wrong_side", "miss", "gutter"]


@dataclass(frozen=True)
class Split:
    code: str
    pins: tuple[int, ...]
    target: int
    direction: Literal["left", "right"]
    shift: int = 0


SPLITS: tuple[Split, ...] = (
    Split("S1", (5, 7), 5, "left"),
    Split("S2", (4, 5, 7), 5, "left"),
    Split("S3", (5, 10), 5, "right"),
    Split("S4", (5, 6, 10), 5, "right"),
    Split("S5", (8, 10), 8, "right"),
    Split("S6", (6, 8), 8, "right"),
    Split("S7", (7, 9), 9, "left"),
    Split("S8", (4, 9), 9, "left"),
)


@dataclass(frozen=True)
class SplitProblem:
    split: Split
    ball: BallProblem  # 1단계에서 크기를 구한 그 공


def generate_split_problem(ball: BallProblem, rng: random.Random | None = None) -> SplitProblem:
    rng = rng or random.Random()
    template = rng.choice(SPLITS)
    shift = rng.randint(-5, 5)
    split = Split(f"{template.code}_{shift}", template.pins, template.target, template.direction, shift)
    return SplitProblem(split=split, ball=ball)


def aim_point(problem: SplitProblem) -> float:
    offset = problem.ball.diameter / 2 + PIN_RADIUS
    position = PINS[problem.split.target] + problem.split.shift
    if problem.split.direction == "left":
        return round(position + offset, 2)
    return round(position - offset, 2)


def check_split_answer(problem: SplitProblem, answer: float) -> AnswerResult:
    target = problem.split.target
    ball_radius = problem.ball.diameter / 2
    offset = ball_radius + PIN_RADIUS
    correct_value = aim_point(problem)
    correct = is_close(answer, correct_value)
    side = "오른쪽" if problem.split.direction == "left" else "왼쪽"
    sign = "+" if problem.split.direction == "left" else "-"
    explanation = (
        f"{target}번 핀의 {side} 면을 때려야 반대편으로 튕긴다. "
        f"공 반지름 {ball_radius}cm + 핀 반지름 {PIN_RADIUS}cm = {offset}cm, "
        f"공 중심 = {PINS[target] + problem.split.shift} {sign} {offset} = {correct_value}cm."
    )
    return AnswerResult(correct=correct, explanation=explanation)


def throw_outcome(problem: SplitProblem, answer: float) -> Outcome:
    """공 중심이 answer(cm)를 지날 때 목표 핀에 무슨 일이 생기는지."""
    ball_radius = problem.ball.diameter / 2
    if answer - ball_radius < 0 or answer + ball_radius > LANE_WIDTH:
        return "gutter"
    if is_close(answer, aim_point(problem)):
        return "spare"

    offset = answer - (PINS[problem.split.target] + problem.split.shift)
    if abs(offset) > ball_radius + PIN_RADIUS:
        return "miss"

    # 핀을 왼쪽으로 밀려면 핀의 오른쪽 면(offset > 0)을 때려야 한다 (plan.md 5.3).
    hit_side = 1 if problem.split.direction == "left" else -1
    return "thick" if offset * hit_side >= 0 else "wrong_side"
