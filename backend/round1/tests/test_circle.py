import random

from games.bowling.circle import (
    BALL_PROBLEMS,
    BallProblem,
    check_ball_size_answer,
    generate_ball_size_problem,
)


def test_every_problem_has_code_question_answer_explanation():
    for problem in BALL_PROBLEMS:
        assert problem.code
        assert "cm" in problem.question
        assert problem.answer > 0
        assert problem.explanation


def test_problem_codes_are_unique():
    codes = [problem.code for problem in BALL_PROBLEMS]
    assert len(codes) == len(set(codes))


def test_generate_picks_a_problem_from_the_table():
    problem = generate_ball_size_problem(random.Random(1))

    assert isinstance(problem, BallProblem)
    assert 6 <= problem.answer <= 12.5
    assert problem.circumference == 6 * problem.answer


def test_correct_answer_is_accepted_and_returns_the_authored_explanation():
    problem = BALL_PROBLEMS[0]

    result = check_ball_size_answer(problem, problem.answer)

    assert result.correct is True
    assert result.explanation == problem.explanation


def test_wrong_answer_is_rejected():
    problem = BALL_PROBLEMS[0]

    assert check_ball_size_answer(problem, problem.answer + 1).correct is False


def test_rounding_difference_is_accepted_but_a_real_miss_is_not():
    problem = BALL_PROBLEMS[0]

    assert check_ball_size_answer(problem, problem.answer + 0.02).correct is True
    assert check_ball_size_answer(problem, problem.answer + 0.06).correct is False


def test_answer_is_half_the_diameter():
    for problem in BALL_PROBLEMS:
        assert problem.answer == problem.diameter / 2


def test_generated_problems_have_integer_radius_and_consistent_geometry():
    for seed in range(100):
        problem = generate_ball_size_problem(random.Random(seed))
        assert problem.answer == int(problem.answer)
        assert problem.circumference == 3 * problem.diameter
        assert check_ball_size_answer(problem, problem.circumference / 6).correct
