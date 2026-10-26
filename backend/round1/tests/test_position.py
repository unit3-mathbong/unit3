import pytest

from games.bowling.play import simulate


@pytest.mark.parametrize('x', [0, 6, 23, 53, 83, 99, 105])
def test_launch_position_and_straight_travel(x):
    result = simulate(x, 12, [])
    assert result['gutter'] == (x < 6 or x > 99)
    assert all(frame['bodies'][0]['x'] == x for frame in result['frames'])
    assert result['frames'][-1]['bodies'][0]['y'] > 124


def test_position_hits_pin_and_other_position_misses():
    assert simulate(23, 12, [7])['fallen'] == [7]
    assert simulate(53, 12, [7])['fallen'] == []
