import random
from dataclasses import dataclass, replace

from games.bowling.circle import BallProblem, check_ball_size_answer, generate_ball_size_problem
from games.bowling.common import AnswerResult
from games.bowling.split import SplitProblem, check_split_answer, generate_split_problem

MAX_ATTEMPTS = 3


class WrongStageError(ValueError):
    """Raised when an answer is submitted for a stage that has not started."""


@dataclass(frozen=True)
class StageResult:
    correct: bool
    explanation: str
    attempts_used: int
    stage_complete: bool
    points: int


@dataclass(frozen=True)
class BowlingGame:
    problem: BallProblem | SplitProblem
    attempts: int = 0

    @classmethod
    def start(cls, rng: random.Random | None = None) -> "BowlingGame":
        return cls(generate_ball_size_problem(rng))

    def submit_ball_size_answer(
        self, answer: float, rng: random.Random | None = None
    ) -> tuple["BowlingGame", StageResult]:
        ball = self.problem
        if not isinstance(ball, BallProblem):
            raise WrongStageError("ball-size stage is complete")

        result = check_ball_size_answer(ball, answer)
        # 2단계는 1단계에서 크기를 구한 바로 그 공으로 던진다.
        next_game, stage_result = self._advance(result, lambda: generate_split_problem(ball, rng))
        assert next_game is not None
        return next_game, replace(stage_result, points=10 if result.correct else 0)

    def submit_split_answer(self, answer: float) -> tuple["BowlingGame | None", StageResult]:
        if not isinstance(self.problem, SplitProblem):
            raise WrongStageError("split stage has not started")

        result = check_split_answer(self.problem, answer)
        return self._advance(result, lambda: None)

    def _advance(self, result: AnswerResult, next_problem):
        attempts = self.attempts + 1
        stage_complete = result.correct or attempts >= MAX_ATTEMPTS
        explanation = result.explanation if stage_complete else ""
        points = MAX_ATTEMPTS + 1 - attempts if result.correct else 0
        stage_result = StageResult(result.correct, explanation, attempts, stage_complete, points)
        if not stage_complete:
            return replace(self, attempts=attempts), stage_result

        problem = next_problem()
        next_game = BowlingGame(problem) if problem is not None else None
        return next_game, stage_result
