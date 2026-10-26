from games.bowling.play import simulate


def velocity(frames, index, body=0):
    before, after = frames[index:index + 2]
    return (after['bodies'][body]['y'] - before['bodies'][body]['y']) / (after['t'] - before['t'])


def test_ball_loses_speed_and_pin_falls_progressively():
    result = simulate(53, 16, [1])
    frames = result['frames']
    impact = result['contacts'][0]['t']
    before = next(i for i, frame in enumerate(frames) if frame['t'] > impact) - 2
    after = before + 4
    assert velocity(frames, after) < velocity(frames, before) * .9
    tilts = [frame['bodies'][1]['tilt'] for frame in frames]
    assert sum(0 < tilt < 1 for tilt in tilts) > 5
    assert tilts[-1] == 1
    assert all(a <= b for a, b in zip(tilts, tilts[1:]))
    assert abs(velocity(frames, len(frames) - 2, 1)) < 1
    assert result == simulate(53, 16, [1])
