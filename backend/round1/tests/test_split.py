import random

from games.bowling.circle import BALL_PROBLEMS
from games.bowling.split import (
    LANE_WIDTH,
    PINS,
    SPLITS,
    SplitProblem,
    aim_point,
    check_split_answer,
    generate_split_problem,
    throw_outcome,
)

BALL_STD, BALL_BIG, BALL_SMALL = BALL_PROBLEMS

# games 사용값 § plan.md 6.5 정답표
KNOWN_AIM_POINTS = {
    (5, "left"): {BALL_STD: 69.9, BALL_BIG: 71.5, BALL_SMALL: 66.5},
    (5, "right"): {BALL_STD: 36.1, BALL_BIG: 34.5, BALL_SMALL: 39.5},
    (8, "right"): {BALL_STD: 20.1, BALL_BIG: 18.5, BALL_SMALL: 23.5},
    (9, "left"): {BALL_STD: 84.9, BALL_BIG: 86.5, BALL_SMALL: 81.5},
}


def test_all_splits_target_only_5_8_or_9():
    for split in SPLITS:
        assert split.target in (5, 8, 9)


def test_generate_split_problem_keeps_the_stage_one_ball():
    rng = random.Random(1)
    for _ in range(200):
        problem = generate_split_problem(BALL_BIG, rng)
        assert any(s.pins == problem.split.pins and s.direction == problem.split.direction for s in SPLITS)
        assert -5 <= problem.split.shift <= 5
        assert problem.ball is BALL_BIG


def test_aim_point_matches_spec_answer_table():
    for split in SPLITS:
        key = (split.target, split.direction)
        for ball, expected in KNOWN_AIM_POINTS[key].items():
            problem = SplitProblem(split=split, ball=ball)
            assert aim_point(problem) == expected


def test_aim_point_within_lane_width():
    for split in SPLITS:
        for ball in BALL_PROBLEMS:
            problem = SplitProblem(split=split, ball=ball)
            assert 0 <= aim_point(problem) <= 105


def test_check_split_answer_correct():
    problem = SplitProblem(split=SPLITS[0], ball=BALL_STD)

    result = check_split_answer(problem, aim_point(problem))

    assert result.correct is True


def test_rounding_difference_is_still_correct():
    # 둘레 68.6에서 반올림 없이 계산하면 반지름 10.9236… → 조준점이 0.02cm 어긋난다.
    problem = SplitProblem(split=SPLITS[0], ball=BALL_STD)

    assert check_split_answer(problem, aim_point(problem) + 0.02).correct is True
    assert check_split_answer(problem, aim_point(problem) + 0.06).correct is False


def test_check_split_answer_incorrect():
    problem = SplitProblem(split=SPLITS[0], ball=BALL_STD)

    result = check_split_answer(problem, PINS[problem.split.target])

    assert result.correct is False


def test_check_split_answer_explanation_hit_side_matches_plan_5_3():
    # plan.md 5.3: 핀을 왼쪽으로 밀기 = 공이 핀의 "오른쪽" 면 타격.
    left_problem = SplitProblem(split=SPLITS[0], ball=BALL_STD)  # S1: target 5, left
    assert left_problem.split.direction == "left"

    result = check_split_answer(left_problem, aim_point(left_problem))

    assert "오른쪽 면" in result.explanation
    assert "왼쪽 면" not in result.explanation


def test_check_split_answer_explanation_hit_side_for_right_direction():
    # plan.md 5.3: 핀을 오른쪽으로 밀기 = 공이 핀의 "왼쪽" 면 타격.
    right_problem = SplitProblem(split=SPLITS[2], ball=BALL_STD)  # S3: target 5, right
    assert right_problem.split.direction == "right"

    result = check_split_answer(right_problem, aim_point(right_problem))

    assert "왼쪽 면" in result.explanation
    assert "오른쪽 면" not in result.explanation


def problem_for(target: int, direction: str, ball) -> SplitProblem:
    split = next(s for s in SPLITS if s.target == target and s.direction == direction)
    return SplitProblem(split=split, ball=ball)


def test_exact_aim_point_is_a_spare():
    problem = problem_for(5, "right", BALL_BIG)  # 정답 34.5

    assert throw_outcome(problem, aim_point(problem)) == "spare"


def test_ball_touching_the_wrong_side_of_the_pin():
    problem = problem_for(5, "right", BALL_BIG)  # 핀 53, 오프셋 18.5
    wrong_side = PINS[5] + 18.5

    assert throw_outcome(problem, wrong_side) == "wrong_side"


def test_ball_overlapping_the_pin_centre_is_thick():
    problem = problem_for(5, "right", BALL_BIG)

    assert throw_outcome(problem, PINS[5] - 10) == "thick"
    assert throw_outcome(problem, PINS[5]) == "thick"


def test_ball_that_never_touches_the_target_pin_is_a_miss():
    problem = problem_for(5, "right", BALL_BIG)

    assert throw_outcome(problem, PINS[5] - 30) == "miss"


def test_ball_leaving_the_lane_is_a_gutter():
    problem = problem_for(8, "right", BALL_BIG)  # 공 반지름 12.5

    assert throw_outcome(problem, 5) == "gutter"
    assert throw_outcome(problem, LANE_WIDTH - 5) == "gutter"


def test_gutter_is_checked_before_the_pin_geometry():
    problem = problem_for(8, "right", BALL_BIG)  # 정답 18.5, 공 반지름 12.5

    assert throw_outcome(problem, 0) == "gutter"


def test_left_direction_thick_when_offset_positive():
    # direction="left"일 때: hit_side=1이므로 offset >= 0 → thick
    problem = problem_for(5, "left", BALL_BIG)  # 핀 53, 공 반지름 12.5

    assert throw_outcome(problem, PINS[5] + 7) == "thick"


def test_left_direction_wrong_side_when_offset_negative():
    # direction="left"일 때: hit_side=1이므로 offset < 0 → wrong_side
    problem = problem_for(5, "left", BALL_BIG)  # 핀 53, 공 반지름 12.5

    assert throw_outcome(problem, PINS[5] - 8) == "wrong_side"
