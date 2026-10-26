import random

from games.bowling.play import ALL_PINS, SPLIT_PRESETS, PLAY_BALL_SCALE, new_racks, throw


def test_full_rack_then_distinct_random_special_racks():
    seen = set()
    for seed in range(100):
        first, second, third = new_racks(random.Random(seed))
        assert first == ALL_PINS
        assert second != third
        assert tuple(second) in SPLIT_PRESETS
        assert tuple(third) in SPLIT_PRESETS
        seen.update((tuple(second), tuple(third)))
    assert seen == set(SPLIT_PRESETS)


def test_every_special_rack_can_be_cleared_with_every_ball_size():
    for diameter in range(12, 25, 2):
        for rack in SPLIT_PRESETS:
            assert any(set(throw(x, diameter * PLAY_BALL_SCALE, list(rack))) == set(rack)
                       for x in range(15, 91)), (diameter, rack)
