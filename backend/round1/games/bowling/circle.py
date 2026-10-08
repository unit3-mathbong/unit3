import random
from dataclasses import dataclass

from games.bowling.common import AnswerResult, is_close


@dataclass(frozen=True)
class BallProblem:
    """1단계 문제이자 2단계에서 던지는 공. 두 단계가 같은 공을 쓴다."""

    code: str
    circumference: float
    diameter: float
    question: str
    explanation: str

    @property
    def answer(self) -> float:
        """1단계 정답(반지름). 지름의 절반이라 따로 적지 않는다."""
        return self.diameter / 2


PI = 3


def make_ball(radius: int, code: str) -> BallProblem:
    circumference = 2 * PI * radius
    return BallProblem(
        code, circumference, radius * 2,
        f"공의 둘레는 {circumference}cm입니다. 반지름은 몇 cm일까요? (이 게임에서는 π = 3)",
        f"지름 = {circumference} ÷ 3 = {radius * 2}cm, 반지름 = {circumference} ÷ 6 = {radius}cm.",
    )


BALL_PROBLEMS = tuple(make_ball(radius, f"C{i}") for i, radius in enumerate((10, 12, 8), 1))


def generate_ball_size_problem(rng: random.Random | None = None) -> BallProblem:
    radius = (rng or random.Random()).randint(6, 12)
    return make_ball(radius, f"R{radius}")


def check_ball_size_answer(problem: BallProblem, answer: float) -> AnswerResult:
    return AnswerResult(correct=is_close(answer, problem.answer), explanation=problem.explanation)
