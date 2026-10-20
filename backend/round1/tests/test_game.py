import random

import pytest

from games.bowling.circle import BallProblem
from games.bowling.game import MAX_ATTEMPTS, BowlingGame, WrongStageError
from games.bowling.split import SplitProblem, aim_point


def wrong_ball_size_answer(game: BowlingGame) -> float:
    return game.problem.answer + 100


def correct_ball_size_answer(game: BowlingGame) -> float:
    return game.problem.answer


def wrong_split_answer(game: BowlingGame) -> float:
    return aim_point(game.problem) + 100


def test_game_starts_with_ball_size_problem():
    game = BowlingGame.start(random.Random(1))

    assert isinstance(game.problem, BallProblem)
    assert game.attempts == 0


def test_wrong_ball_size_answer_stays_in_stage_one_until_exhausted():
    game = BowlingGame.start(random.Random(1))
    problem = game.problem

    for attempt in range(1, MAX_ATTEMPTS):
        game, result = game.submit_ball_size_answer(wrong_ball_size_answer(game))
        assert result.correct is False
        assert result.attempts_used == attempt
        assert result.stage_complete is False
        assert game.problem is problem
        assert game.attempts == attempt


def test_wrong_answer_before_exhaustion_does_not_leak_explanation():
    game = BowlingGame.start(random.Random(1))

    game, result = game.submit_ball_size_answer(wrong_ball_size_answer(game))

    assert result.stage_complete is False
    assert result.explanation == ""


def test_explanation_is_revealed_once_stage_completes():
    game = BowlingGame.start(random.Random(1))

    game, result = game.submit_ball_size_answer(correct_ball_size_answer(game), random.Random(2))

    assert result.stage_complete is True
    assert result.explanation != ""


def test_ball_size_stage_advances_after_max_attempts_even_if_wrong():
    game = BowlingGame.start(random.Random(1))

    for _ in range(MAX_ATTEMPTS):
        game, result = game.submit_ball_size_answer(wrong_ball_size_answer(game))

    assert result.correct is False
    assert result.attempts_used == MAX_ATTEMPTS
    assert result.stage_complete is True
    assert isinstance(game.problem, SplitProblem)


def test_correct_ball_size_answer_advances_immediately():
    game = BowlingGame.start(random.Random(1))

    next_game, result = game.submit_ball_size_answer(correct_ball_size_answer(game), random.Random(2))

    assert result.correct is True
    assert result.attempts_used == 1
    assert result.stage_complete is True
    assert isinstance(next_game.problem, SplitProblem)
    assert next_game.attempts == 0


def test_split_answer_checks_and_finishes_game_on_correct():
    game = BowlingGame.start(random.Random(1))
    game, _ = game.submit_ball_size_answer(correct_ball_size_answer(game), random.Random(2))

    next_game, result = game.submit_split_answer(aim_point(game.problem))

    assert result.correct is True
    assert result.stage_complete is True
    assert next_game is None


def test_split_stage_finishes_after_max_attempts_even_if_wrong():
    game = BowlingGame.start(random.Random(1))
    game, _ = game.submit_ball_size_answer(correct_ball_size_answer(game), random.Random(2))

    next_game = game
    for _ in range(MAX_ATTEMPTS):
        next_game, result = game.submit_split_answer(wrong_split_answer(game))
        game = next_game if next_game is not None else game

    assert result.attempts_used == MAX_ATTEMPTS
    assert result.stage_complete is True
    assert next_game is None


def test_split_answer_is_rejected_before_stage_two():
    game = BowlingGame.start(random.Random(1))

    with pytest.raises(WrongStageError, match="split stage has not started"):
        game.submit_split_answer(50)


def test_ball_size_answer_is_rejected_after_stage_one_complete():
    game = BowlingGame.start(random.Random(1))
    game, _ = game.submit_ball_size_answer(correct_ball_size_answer(game), random.Random(2))

    with pytest.raises(WrongStageError, match="ball-size stage is complete"):
        game.submit_ball_size_answer(20)


def test_first_try_correct_scores_ten_points():
    game = BowlingGame.start(random.Random(1))

    _, result = game.submit_ball_size_answer(correct_ball_size_answer(game), random.Random(2))

    assert result.points == 10


def test_third_try_correct_scores_ten_points():
    game = BowlingGame.start(random.Random(1))
    for _ in range(MAX_ATTEMPTS - 1):
        game, _ = game.submit_ball_size_answer(wrong_ball_size_answer(game))

    _, result = game.submit_ball_size_answer(correct_ball_size_answer(game), random.Random(2))

    assert result.points == 10


def test_exhausted_attempts_score_zero():
    game = BowlingGame.start(random.Random(1))

    for _ in range(MAX_ATTEMPTS):
        game, result = game.submit_ball_size_answer(wrong_ball_size_answer(game))

    assert result.stage_complete is True
    assert result.points == 0


def test_points_are_zero_while_the_stage_is_unfinished():
    game = BowlingGame.start(random.Random(1))

    _, result = game.submit_ball_size_answer(wrong_ball_size_answer(game))

    assert result.stage_complete is False
    assert result.points == 0


def test_stage_two_throws_the_stage_one_ball():
    game = BowlingGame.start(random.Random(1))
    ball = game.problem

    next_game, _ = game.submit_ball_size_answer(correct_ball_size_answer(game), random.Random(2))

    assert next_game.problem.ball is ball
