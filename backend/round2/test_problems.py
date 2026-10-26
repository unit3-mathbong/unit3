import random

from main import PROBLEM_TIERS, generate_problems


def test_random_problems_increase_in_difficulty():
    seen = [set(), set(), set()]
    for seed in range(200):
        problems = generate_problems(random.Random(seed))
        assert len(problems) == 3
        assert problems[0][2] < problems[1][2] < problems[2][2]
        for index, (a, b, answer) in enumerate(problems):
            assert a*a + b*b == answer*answer
            triple = (*sorted((a, b)), answer)
            assert triple in PROBLEM_TIERS[index]
            seen[index].add(triple)
    assert seen == [set(tier) for tier in PROBLEM_TIERS]
