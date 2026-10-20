from app.physics import evaluate, score_game, generate_rounds, defender_box
from types import SimpleNamespace


def test_bank_shot_scores_without_swish_bonus():
    level = {"x": 9, "y": 3.5, "rim": .62, "obstacles": []}
    result = evaluate(-.1, 1.14, level)
    assert result["success"]
    assert not result["perfect"]
    assert score_game([[SimpleNamespace(a=-.1, b=1.14)]], [level])[:2] == (300, 1)


def test_wall_blocks_before_board():
    level = {"x": 9, "y": 3.5, "rim": .62, "obstacles": [(4, .6, 0, 8)]}
    assert not evaluate(-.1, 1.14, level)["success"]


def test_rim_bounce_in_and_out():
    level = {"x": 9, "y": 3.5, "rim": .62, "obstacles": []}
    for b, success in [(1.1, True), (1.12, False)]:
        result = evaluate(-.1, b, level)
        assert result["success"] == success
        assert result["rimHit"]
        assert not result["perfect"]


def test_generated_defenders_replace_walls_and_repeat_for_server_replay():
    levels = generate_rounds("defender-test")
    assert levels == generate_rounds("defender-test")
    for i, level in enumerate(levels):
        assert all(box[2] > 0 for box in level["obstacles"])
        assert len(level["obstacles"]) == (0 if i == 0 else 1)
        for defender in level["defenders"]:
            assert defender["height"] >= 2.7
            ground = defender_box(defender, 0)
            samples = [defender_box(defender, i / 40) for i in range(400)]
            assert ground[2] == 0
            assert max(box[2] for box in samples) > 2.1
            assert max(box[0] for box in samples) - min(box[0] for box in samples) > 1
            assert samples[20] != samples[116]
