import json
import math
import random
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient

import main
<<<<<<< HEAD
from games.bowling.play import ALL_PINS, PINS, PLAY_BALL_SCALE, aim_direction, back_row_x, new_racks, simulate, throw
=======
from games.bowling.play import ALL_PINS, PINS, PLAY_BALL_SCALE, PLAY_BALL_VISUAL_SCALE, RACK_POOL, SPLIT_PRESETS, aim_direction, back_row_x, new_racks, simulate, throw, throw_points
>>>>>>> jooin

DIAMETERS = range(12, 25, 2)
RACKS = [ALL_PINS, [7, 10], [4, 6]]


@pytest.fixture
def client(monkeypatch):
    saves = []
    monkeypatch.setattr(main.db, '_connection_settings', lambda: {})
    monkeypatch.setattr(main.db, 'start_game', lambda _: 123)
    monkeypatch.setattr(main.db, 'save_attempt', lambda *args: None)
    monkeypatch.setattr(main.db, 'save_bowl', lambda *args: saves.append(args))
    with TestClient(main.app) as client:
        client.saves = saves
        yield client


def start(client, correct_on=1):
    game = client.post('/api/games').json()
    session = main.sessions[game['id']]
    session.racks = [list(rack) for rack in RACKS]
    url = f"/api/games/{game['id']}"
    for attempt in range(1, 4):
        size = client.post(url + '/ball-size', json={
            'answer': session.game.problem.answer if attempt == correct_on else -1}).json()
        if size['stage'] == 'split':
            return url, size
    raise AssertionError('stage two never started')


def test_racks():
    assert SPLIT_PRESETS == (
        (7, 10), (7, 9), (8, 10), (4, 6), (5, 7), (5, 10),
        (4, 7, 10), (6, 7, 10), (7, 8, 10), (7, 9, 10),
        (4, 6, 7, 10), (4, 6, 8, 10),
    )
    assert RACK_POOL == (tuple(ALL_PINS), *SPLIT_PRESETS)
    assert len(set(RACK_POOL)) == 13
    assert [len(rack) for rack in SPLIT_PRESETS] == [2] * 6 + [3] * 4 + [4] * 2
    assert all(1 not in rack and len(set(rack)) == len(rack) for rack in SPLIT_PRESETS)
    for index, preset in enumerate(RACK_POOL):
        rng = MagicMock()
        selected = [RACK_POOL[(index + offset) % len(RACK_POOL)] for offset in range(3)]
        rng.sample.return_value = selected
        racks = new_racks(rng)
        assert racks == [list(rack) for rack in selected]
        rng.sample.assert_called_once_with(RACK_POOL, 3)
        racks[0].clear()
        assert racks[1:] == [list(rack) for rack in selected[1:]]
        assert new_racks(rng)[0] == list(preset)
        assert len(preset) >= 2
        assert set(preset) <= set(ALL_PINS)
    seen = set()
    for seed in range(100):
        racks = new_racks(random.Random(seed))
        assert len(racks) == len({tuple(rack) for rack in racks}) == 3
        assert all(tuple(rack) in RACK_POOL for rack in racks)
        seen.update(tuple(rack) for rack in racks)
    assert seen == set(RACK_POOL)
    assert len(ALL_PINS) == 10
    assert new_racks(random.Random(42)) == new_racks(random.Random(42))


@pytest.mark.parametrize('rack', RACK_POOL)
def test_normalized_rack_points(rack):
    for count in range(len(rack) + 1):
        assert throw_points(list(rack), list(rack[:count])) == 10 * count // len(rack)
    assert throw_points(list(rack), list(rack)) == 10


@pytest.mark.parametrize('rack, expected', [
    ([4, 7, 10], [3, 6, 10]),
    ([4, 6, 7, 10], [2, 5, 7, 10]),
])
def test_partial_split_scores_discard_fraction(rack, expected):
    assert [throw_points(rack, rack[:count]) for count in range(1, len(rack) + 1)] == expected


def test_geometry_unchanged():
    expected = [(53, 70), (43, 88), (63, 88), (33, 106), (53, 106),
                (73, 106), (23, 124), (43, 124), (63, 124), (83, 124)]
    assert [(p['id'], p['x'], p['y']) for p in PINS] == [
        (i, x, y) for i, (x, y) in enumerate(expected, 1)]
    assert (PLAY_BALL_SCALE, PLAY_BALL_VISUAL_SCALE) == (.66, .9375)
    for rack in RACK_POOL:
        bodies = simulate(90, 20, list(rack))['frames'][0]['bodies']
        assert (bodies[0]['x'], bodies[0]['y']) == (53, 0)
        assert [(b['id'], b['x'], b['y']) for b in bodies[1:]] == [
            (i, x, y) for i, (x, y) in enumerate(expected, 1) if i in rack]


@pytest.mark.parametrize('diameter', DIAMETERS)
def test_physics(diameter):
    assert len(throw(90, diameter)) == 8
    for aim in (86, 88, 92, 94):
        expected = 9 if diameter in (12, 14) and aim in (88, 92) else 10
        assert len(throw(aim, diameter)) == expected
    for aim in range(1, 9):
        assert len(throw(90 + aim, diameter)) == len(throw(90 - aim, diameter))
    assert len(throw(74, diameter)) < 8
    for aim in (0, 1, 179, 180):
        result = simulate(aim, diameter)
        assert result['gutter']
        assert result['fallen'] == result['contacts'] == []
        assert all(body['tilt'] == 0 for frame in result['frames'] for body in frame['bodies'])
    for pin in PINS[-4:]:
        aim = round(90 + math.degrees(math.atan2(pin['x'] - 53, pin['y'])))
        assert throw(aim, diameter, [pin['id']]) == [pin['id']]
    assert throw(90, diameter, [7]) == throw(90, diameter, [10]) == []


def test_replay_and_rack_specific_contacts():
    for aim, diameter, rack in ((90, 20, ALL_PINS), (104, 20, [10]), (76, 20, [7]),
                                (94, 12, ALL_PINS), (86, 12, ALL_PINS)):
        result = simulate(aim, diameter, rack)
        assert result == simulate(aim, diameter, rack)
        assert sorted(c['pin'] for c in result['contacts']) == sorted(result['fallen'])
        assert result['frames'][0]['bodies'][0]['x'] == 53
        assert result['contacts'][0]['t'] > .4
        for frame in result['frames']:
            assert [body['id'] for body in frame['bodies']] == [0, *rack]
            for body in frame['bodies']:
                assert all(math.isfinite(value) for value in body.values())
                if body['id'] == 0 and frame['t'] < result['contacts'][0]['t']:
                    dx, dy = aim_direction(aim)
                    assert body['x'] == pytest.approx(53 + body['y'] * dx / dy, abs=.0001)
        for contact in result['contacts']:
            assert contact['pin'] in rack and contact['from'] in [0, *rack]
            for frame in result['frames']:
                if frame['t'] < contact['t']:
                    assert next(b for b in frame['bodies'] if b['id'] == contact['pin'])['tilt'] == 0
        assert result['fallen'] == [b['id'] for b in result['frames'][-1]['bodies'] if b['tilt'] > 0]
    assert any(c['from'] != 0 for c in simulate(90, 20)['contacts'])
    assert simulate(90, 20, [])['fallen'] == []


@pytest.mark.parametrize('aim, direction', [(0, (-1., 0.)), (90, (0., 1.)), (180, (1., 0.))])
def test_axis_directions_and_api(client, aim, direction):
    assert aim_direction(aim) == direction
    assert back_row_x(aim) == (53 if aim == 90 else None)
    url, _ = start(client)
    response = client.post(url + '/bowl', json={'aim': aim, 'turn': 1})
    assert response.status_code == 200
    result = response.json()
    json.dumps(result, allow_nan=False)
    assert result['aim'] == client.saves[0][2] == aim
    if aim != 90:
        assert result['gutter']
        assert result['contacts'] == result['fallen'] == []
        assert all(frame['bodies'][0]['y'] == 0 for frame in result['frames'])


@pytest.mark.parametrize('aim', range(181))
def test_constant_launch_speed_and_finite_replay(aim):
    dx, dy = aim_direction(aim)
    assert math.hypot(dx, dy) == pytest.approx(1)
    result = simulate(aim, 20, [])
    json.dumps(result, allow_nan=False)
    ball = result['frames'][1]['bodies'][0]
    distance = sum(105 / 120 * math.exp(-.12 / 120 * step) for step in range(4))
    assert ball['x'] == pytest.approx(53 + distance * dx, abs=.00005)
    assert ball['y'] == pytest.approx(distance * dy, abs=.00005)


def test_stage_and_metadata(client):
    game = client.post('/api/games').json()
    assert client.post(f"/api/games/{game['id']}/bowl", json={'aim': 0, 'turn': 1}).status_code == 409
    _, size = start(client)
    p = size['problem']
    assert (p['start_x'], p['arrow_ratio'], p['arrow_y']) == (53, 5, 24.8)
    assert p['racks'] == RACKS
    assert len(p['play_pins']) == 10
    assert PLAY_BALL_SCALE == .66
    assert p['play_ball_diameter'] == p['ball_diameter'] * .66
    assert p['play_ball_visual_diameter'] == p['ball_diameter'] * .9375


@pytest.mark.parametrize('diameter', DIAMETERS)
def test_reduced_ball_physics(diameter):
    effective = diameter * PLAY_BALL_SCALE
    for pin in PINS[-4:]:
        aim = round(90 + math.degrees(math.atan2(pin['x'] - 53, pin['y'])))
        assert throw(aim, effective, [pin['id']]) == [pin['id']]
    for aim in range(181):
        result = simulate(aim, effective, [])
        dx, dy = aim_direction(aim)
        landing = 53 + 124 * dx / dy if dy else None
        assert back_row_x(aim) == landing
        assert result['gutter'] == (landing is None or landing - effective / 2 < 0 or landing + effective / 2 > 105)
        for frame in result['frames']:
            ball = frame['bodies'][0]
            assert (ball['x'] - 53) * dy == pytest.approx(ball['y'] * dx, abs=.0001)
    # A direct head-pin collision starts when the actual radii overlap.
    result = simulate(90, effective, [1])
    hit_time = result['contacts'][0]['t']
    dt = 1 / 120
    step = round(hit_time / dt)
    travel = sum(105 * math.exp(-.12 * dt * i) * dt for i in range(step))
    previous = travel - 105 * math.exp(-.12 * dt * (step - 1)) * dt
    assert 70 - travel < effective / 2 + 6 <= 70 - previous


def test_api_scales_collision_diameter_exactly_once(client, monkeypatch):
    url, size = start(client)
    calls = []
    def record(aim, diameter, rack):
        calls.append(diameter)
        return simulate(aim, diameter, rack)
    monkeypatch.setattr(main, 'simulate', record)
    body = {'aim': 94, 'turn': 1}
    result = client.post(url + '/bowl', json=body).json()
    expected = simulate(94, size['problem']['ball_diameter'] * .66, ALL_PINS)
    for key, value in expected.items():
        assert result[key] == value
    assert client.post(url + '/bowl', json=body).json() == result
    assert calls == [size['problem']['play_ball_diameter']]


def test_validation_retry_finish(client):
    url, _ = start(client)
    for aim in (1.5, 1.0, 90.0, -1, 181, '90', True, False, None):
        assert client.post(url + '/bowl', json={'aim': aim, 'turn': 1}).status_code == 422
    for turn in (0, 4, 1.5, '1', True, None):
        assert client.post(url + '/bowl', json={'aim': 0, 'turn': turn}).status_code == 422
    assert client.post(url + '/bowl', json={'position': 53, 'turn': 1}).status_code == 422
    assert client.post(url + '/bowl', json={'aim': 0, 'turn': 2}).status_code == 409
    responses = []
    for turn in range(1, 4):
        body = {'aim': 1, 'turn': turn}
        result = client.post(url + '/bowl', json=body).json()
        responses.append(result)
        assert client.post(url + '/bowl', json=body).json() == result
        assert result['aim'] == 1 and 'position' not in result
        assert len(client.saves) == turn
        assert result['stage'] == ('finished' if turn == 3 else 'playing')
        assert client.post(url + '/bowl', json={'aim': 0, 'turn': turn}).status_code == 409
    for turn, result in enumerate(responses, 1):
        assert client.post(url + '/bowl', json={'aim': 1, 'turn': turn}).json() == result
    assert len(client.saves) == 3
    assert client.saves[-1][-1] is True


@pytest.mark.parametrize('failed_turn', (1, 3))
def test_failed_save_does_not_consume_turn(client, monkeypatch, failed_turn):
    url, _ = start(client)
    for turn in range(1, failed_turn):
        client.post(url + '/bowl', json={'aim': 0, 'turn': turn})
    def fail(*args):
        raise RuntimeError('offline')
    monkeypatch.setattr(main.db, 'save_bowl', fail)
    with pytest.raises(RuntimeError):
        client.post(url + '/bowl', json={'aim': 0, 'turn': failed_turn})
    session = main.sessions[url.rsplit('/', 1)[1]]
    assert len(session.throws) == failed_turn - 1
    assert session.play_result is None
    monkeypatch.setattr(main.db, 'save_bowl', lambda *args: None)
    assert client.post(url + '/bowl', json={'aim': 0, 'turn': failed_turn}).status_code == 200


@pytest.mark.parametrize('correct_on', (1, 2, 3, None))
@pytest.mark.parametrize('last_aim', (76, 90))
def test_scoring_and_persistence_arguments(client, correct_on, last_aim):
    url, size = start(client, correct_on)
    bonus = 10 if correct_on else 0
    assert size['points'] == size['problem']['ball_points'] == bonus
    first_points = len(throw(92, size['problem']['play_ball_diameter']))
<<<<<<< HEAD
    for turn, aim in enumerate((92, 104, last_aim), 1):
        result = client.post(url + '/bowl', json={'aim': aim, 'turn': turn}).json()
        expected = first_points if turn == 1 else (0 if turn == 3 and last_aim == 90 else 10)
        assert result['points'] == expected
    total = first_points + (10 if last_aim == 90 else 20)
    assert result['score'] == bonus + total
    assert result['split_points'] == result['pins_total'] == total
    assert result['max_score'] == 40
    assert [row[2:5] for row in client.saves] == [
        (92, first_points == 10, f'pins_{first_points}'), (104, True, 'spare10_hit'),
        (last_aim, last_aim == 76, 'spare7_hit' if last_aim == 76 else 'spare7_miss')]
=======
    expected_points = []
    expected_rows = []
    for turn, aim in enumerate((92, 104, last_aim), 1):
        result = client.post(url + '/bowl', json={'aim': aim, 'turn': turn}).json()
        rack = RACKS[turn - 1]
        fallen = throw(aim, size['problem']['play_ball_diameter'], rack)
        expected = 10 * len(fallen) // len(rack)
        expected_points.append(expected)
        expected_rows.append((aim, len(fallen) == len(rack), f'pins_{len(fallen)}'))
        assert result['points'] == expected
    assert expected_points[0] == first_points
    total = sum(expected_points)
    assert result['score'] == bonus + total
    assert result['split_points'] == result['pins_total'] == total
    assert result['max_score'] == 40
    assert [row[2:5] for row in client.saves] == expected_rows
>>>>>>> jooin
    assert client.saves[-1][5:7] == (bonus, total)


@pytest.mark.parametrize('rack', RACK_POOL)
def test_api_max_score_for_every_rack(client, monkeypatch, rack):
    url, _ = start(client)
    main.sessions[url.rsplit('/', 1)[1]].racks = [list(rack) for _ in range(3)]
    monkeypatch.setattr(main, 'simulate', lambda aim, diameter, standing: {'fallen': list(standing)})
    for turn in range(1, 4):
        result = client.post(url + '/bowl', json={'aim': 90, 'turn': turn}).json()
        assert result['points'] == 10
        assert result['pins_total'] == turn * 10
    assert result['score'] == result['max_score'] == 40
    assert result['split_points'] == 30
    assert client.saves[-1][5:7] == (10, 30)


@pytest.mark.parametrize('finished', (False, True))
@pytest.mark.parametrize('failure', (None, 'insert', 'update', 'commit'))
def test_save_bowl_transaction(monkeypatch, finished, failure):
    if failure == 'update' and not finished:
        pytest.skip('no update on intermediate throws')
    connection = MagicMock()
    connection.__enter__.return_value = connection
    cursor = connection.cursor.return_value.__enter__.return_value
    monkeypatch.setattr(main.db, 'connect', lambda: connection)
    monkeypatch.setattr(main.db, '_now', lambda: 'now')
    if failure in ('insert', 'update'):
        cursor.execute.side_effect = [RuntimeError('offline')] if failure == 'insert' else [None, RuntimeError('offline')]
    elif failure == 'commit':
        connection.commit.side_effect = RuntimeError('offline')
    args = (123, 3 if finished else 2, 76, True, 'spare7_hit', 10, 30, 456, finished)
    if failure:
        with pytest.raises(RuntimeError):
            main.db.save_bowl(*args)
        connection.rollback.assert_called_once()
    else:
        main.db.save_bowl(*args)
        connection.commit.assert_called_once()
        connection.rollback.assert_not_called()
    connection.begin.assert_called_once()
    sql, params = cursor.execute.call_args_list[0].args
    assert "'BOWL40'" in sql and "'split'" in sql
    assert params == (123, args[1], 76, True, 'spare7_hit', 'now')
    if finished and failure != 'insert':
        sql, params = cursor.execute.call_args_list[1].args
        assert 'UPDATE round1_games' in sql
        assert params == ('now', 10, 30, 40, 456, 123)
    else:
        assert cursor.execute.call_count == 1
