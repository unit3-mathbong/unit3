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


# 수학동아리가 문제를 추가할 때는 이 표에 한 줄만 더 쓰면 된다.
# 여기 적은 공이 2단계에서도 그대로 굴러간다.
BALL_PROBLEMS: tuple[BallProblem, ...] = (
    BallProblem(
        code="C1",
        circumference=68.6,
        diameter=21.8,
        question="이 공의 둘레는 68.6cm입니다. 반지름은 몇 cm일까요? (π = 3.14, 소수점 첫째 자리까지 반올림)",
        explanation="68.6 ÷ (2×3.14) = 10.9236… ≈ 10.9cm (소수점 첫째 자리 반올림). "
        "USBC 규정 상한. 프로 경기용 공이 정확히 이 크기다.",
    ),
    BallProblem(
        code="C2",
        circumference=78.5,
        diameter=25.0,
        question="이 공의 둘레는 78.5cm입니다. 반지름은 몇 cm일까요? (π = 3.14, 소수점 첫째 자리까지 반올림)",
        explanation="78.5 ÷ (2×3.14) = 12.5cm. 규정보다 커서 공식 경기에 못 쓴다. 볼 리턴 장치에 걸린다.",
    ),
    BallProblem(
        code="C3",
        circumference=47.1,
        diameter=15.0,
        question="이 공의 둘레는 47.1cm입니다. 반지름은 몇 cm일까요? (π = 3.14, 소수점 첫째 자리까지 반올림)",
        explanation="47.1 ÷ (2×3.14) = 7.5cm. 너무 작고 가벼워 핀을 넘어뜨릴 힘이 부족하다.",
    ),
)


def generate_ball_size_problem(rng: random.Random | None = None) -> BallProblem:
    radius = (rng or random.Random()).randint(12, 25) / 2
    circumference = round(6.28 * radius, 2)
    return BallProblem(f"R{int(radius * 10)}", circumference, radius * 2,
                       f"공의 둘레는 {circumference}cm입니다. 반지름은 몇 cm일까요? (π = 3.14)",
                       f"반지름 = {circumference} ÷ 6.28 = {radius}cm")


def check_ball_size_answer(problem: BallProblem, answer: float) -> AnswerResult:
    return AnswerResult(correct=is_close(answer, problem.answer), explanation=problem.explanation)
